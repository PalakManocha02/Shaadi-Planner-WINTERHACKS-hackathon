#!/usr/bin/env bash
# Deploys Shaadi Planner to AWS (ap-south-1): build stack, API image (built by
# CodeBuild, no local Docker), API stack, then the web app on Amplify.
# Needs: AWS CLI v2 signed in (aws login), node/npm, zip, python3.
set -euo pipefail

REGION="${AWS_REGION:-ap-south-1}"
BUILD_STACK="${BUILD_STACK:-shaadi-planner-build}"
APP_STACK="${APP_STACK:-shaadi-planner-app}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
export AWS_REGION="$REGION" AWS_DEFAULT_REGION="$REGION"

out() { aws cloudformation describe-stacks --stack-name "$1" \
          --query "Stacks[0].Outputs[?OutputKey=='$2'].OutputValue" --output text; }

echo "==> 1/5 Build stack ($BUILD_STACK)"
aws cloudformation deploy --stack-name "$BUILD_STACK" \
  --template-file "$ROOT/deploy/bootstrap.yaml" --capabilities CAPABILITY_IAM --no-fail-on-empty-changeset
BUCKET=$(out "$BUILD_STACK" SourceBucket)
PROJECT=$(out "$BUILD_STACK" BuildProject)
REPO_URI=$(out "$BUILD_STACK" RepositoryUri)
APP_ID=$(out "$BUILD_STACK" AmplifyAppId)
WEB_URL=$(out "$BUILD_STACK" WebUrl)

if [[ "${SKIP_IMAGE:-0}" != 1 ]]; then
  echo "==> 2/5 API image (CodeBuild)"
  (cd "$ROOT/backend" && zip -qr "$WORK/api-source.zip" Dockerfile .dockerignore requirements.txt \
     lambda_handler.py shaadi -x '*/__pycache__/*' '*.pyc')
  aws s3 cp --quiet "$WORK/api-source.zip" "s3://$BUCKET/api-source.zip"
  BUILD_ID=$(aws codebuild start-build --project-name "$PROJECT" --query build.id --output text)
  echo "    build $BUILD_ID"
  while :; do
    STATUS=$(aws codebuild batch-get-builds --ids "$BUILD_ID" --query 'builds[0].buildStatus' --output text)
    [[ "$STATUS" != IN_PROGRESS ]] && break
    sleep 15
  done
  if [[ "$STATUS" != SUCCEEDED ]]; then
    echo "Image build $STATUS. Logs: aws logs tail /aws/codebuild/$PROJECT" >&2; exit 1
  fi
fi
DIGEST=$(aws ecr describe-images --repository-name "${REPO_URI#*/}" --image-ids imageTag=latest \
  --query 'imageDetails[0].imageDigest' --output text)

echo "==> 3/5 API stack ($APP_STACK)"
aws cloudformation deploy --stack-name "$APP_STACK" \
  --template-file "$ROOT/deploy/app.yaml" --capabilities CAPABILITY_IAM --no-fail-on-empty-changeset \
  --parameter-overrides "ImageUri=$REPO_URI@$DIGEST" "WebOrigin=$WEB_URL"
API_URL=$(out "$APP_STACK" ApiUrl)

echo "==> 4/5 Web app build"
(cd "$ROOT/web" && npm ci --silent && VITE_API_BASE="$API_URL/api" npx vite build --logLevel warn)
(cd "$ROOT/web/dist" && zip -qr "$WORK/web.zip" .)

echo "==> 5/5 Amplify deploy"
read -r JOB_ID UPLOAD_URL < <(aws amplify create-deployment --app-id "$APP_ID" --branch-name main \
  --query '[jobId,zipUploadUrl]' --output text)
curl -sSf -X PUT -H "Content-Type: application/zip" --data-binary "@$WORK/web.zip" "$UPLOAD_URL" >/dev/null
aws amplify start-deployment --app-id "$APP_ID" --branch-name main --job-id "$JOB_ID" >/dev/null
while :; do
  STATUS=$(aws amplify get-job --app-id "$APP_ID" --branch-name main --job-id "$JOB_ID" \
    --query 'job.summary.status' --output text)
  [[ "$STATUS" == SUCCEED || "$STATUS" == FAILED || "$STATUS" == CANCELLED ]] && break
  sleep 5
done
[[ "$STATUS" == SUCCEED ]] || { echo "Amplify deployment $STATUS" >&2; exit 1; }

echo
echo "Web app: $WEB_URL"
echo "API:     $API_URL/api"
