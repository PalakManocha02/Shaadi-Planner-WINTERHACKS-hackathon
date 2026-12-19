# The API on AWS Lambda: OR-Tools solver, Strands + Bedrock message agent, DynamoDB store.
# Built in AWS by CodeBuild (deploy/deploy.sh), so no local Docker is needed.
FROM public.ecr.aws/lambda/python:3.13-arm64

COPY requirements.txt ${LAMBDA_TASK_ROOT}/
RUN pip install --no-cache-dir -r ${LAMBDA_TASK_ROOT}/requirements.txt

COPY shaadi ${LAMBDA_TASK_ROOT}/shaadi
COPY lambda_handler.py ${LAMBDA_TASK_ROOT}/

CMD ["lambda_handler.handler"]
