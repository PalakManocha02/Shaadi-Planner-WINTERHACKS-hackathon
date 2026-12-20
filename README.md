<p align="center">
  <img src="docs/readme/banner.svg" alt="Shaadi Planner: last-minute wedding changes, the fewest guests moved" width="100%">
</p>

<p align="center">
  <a href="https://main.d1zz54rx9mnj6.amplifyapp.com/#/welcome"><img alt="Live demo" src="https://img.shields.io/badge/live%20demo-open%20the%20app-b63a55?style=for-the-badge"></a>
  <img alt="Amazon Nova on Bedrock" src="https://img.shields.io/badge/Amazon%20Nova-Bedrock-ff9900?style=for-the-badge&logo=amazonwebservices&logoColor=white">
  <img alt="OR-Tools CP-SAT" src="https://img.shields.io/badge/OR--Tools-CP--SAT-4285f4?style=for-the-badge&logo=google&logoColor=white">
  <img alt="React and Three.js" src="https://img.shields.io/badge/React-Three.js-61dafb?style=for-the-badge&logo=react&logoColor=black">
</p>

<p align="center">
  <b>WinterHacks hackathon · version 1</b><br>
  <a href="#-try-it-in-a-minute">Try it</a> ·
  <a href="#-what-it-does">Features</a> ·
  <a href="#-how-it-works">How it works</a> ·
  <a href="#-run-it-locally">Run locally</a> ·
  <a href="#%EF%B8%8F-deploy-to-aws">Deploy</a> ·
  <a href="#-progress">Progress</a>
</p>

---

It's the evening before the wedding. Every seat is planned, and then the family
group chat lights up:

> 💬 *“Chachaji’s family of 6 isn’t coming. Mehra ji ke saath 5 log aur aa rahe hain. And please keep the Sharmas away from the Vermas.”*

**Shaadi Planner** turns that message into seating rules you can check, then
re-seats the hall **moving as few guests as possible**. If the changes can't
fit, it says why ("3 seats short") and leaves the current plan as it is.

| 🧠 AI reads, you approve | 🧮 Solver decides | 🗺️ See the whole hall |
|---|---|---|
| Amazon Nova splits English, Hinglish or mixed messages into rules, each shown next to the words it came from. It asks when a name is unclear and never guesses. | OR-Tools CP-SAT never breaks a table limit, a step-free need or an approved rule, then moves the fewest guests. | A 2D or 3D hall map with seats coloured by guest group. Elders, children and infants are marked on their seats, so colour is never the only signal. |

> [!NOTE]
> The demo wedding of **Aanya & Vihaan** has **400 invented guests** at 40 tables. No real wedding is implied. Please don't upload real guest data.

## 🚀 Try it in a minute

**Live on AWS → [main.d1zz54rx9mnj6.amplifyapp.com/#/welcome](https://main.d1zz54rx9mnj6.amplifyapp.com/#/welcome)**
(after the app has been idle, the first request takes about 10 seconds while Lambda starts)

1. On the Welcome screen choose **Planner → Read a family message**, then **Try an example → Review requests**.
2. Look over the three rules Amazon Nova found, then press **Preview changes**.
3. See who moved and why, then choose **Apply this plan**.

No login is needed. The sample wedding and all 400 guests are invented.

## ✨ What it does

### Welcome, and three views of one wedding

<img src="docs/readme/welcome.jpg" alt="Welcome screen: the couple, Aanya and Vihaan, and three cards: Planner, Bride's side and Groom's side" width="100%">

**Who are you?** The **Planner** gets three starting points: read a family message, check winter
comfort, or see the seating plan. The **Bride's side** and **Groom's side** see the hall and seating
read-only and send requests to the planner. The server filters every family view: each side sees only
its own requests, and status messages never reveal the other side's. Switch at any time with
**View as** in the sidebar, and the logo goes back to Welcome.

### Requests from families, by text or voice

<img src="docs/readme/requests.jpg" alt="Planner start screen: 1 request from families is waiting, with a Review requests button" width="100%">

A family types a request, or presses **Speak** and says it ("Nani ko gate se door bithao"), and sends
it. The planner sees how many are waiting on the start screen and next to **Plot twists**, presses
**Review** to run it through the normal message flow, and approves it by applying the new plan, or
declines it. The family sees **Pending**, **Approved** or **Declined**. Voice uses the browser's own
speech recognition in Indian English, and the planner's message box has the same **Speak** button.

### Family message → rules → new seating

<img src="docs/readme/family-chat.jpg" alt="Family chat: three rules read from a Hinglish message, each beside its source words, with the current seating plan" width="100%">

Each request becomes its own rule, quoted from the message. Uncheck it, change
it or delete it. A name that matches two people turns into a question
("Which Riya: Riya Sharma or Riya Kapoor?"). Requests like "book a cab" are
listed as **Not handled**.

Rules can keep guests together or apart, or seat them **near** or **away from** the entrance or
food. "Kamla Sharma ko thand lagti hai, gate se door bithao" (she feels the cold, seat her away from
the gate) becomes **Keep away from: Entrance**. Words like *door*, *far*, *away* or *paas mat* never
become "near"; if the reading is unclear, the planner is asked.

<img src="docs/readme/changes.jpg" alt="The ripple effect: 5 moved, 5 arriving, 6 cancelled, with each moved guest's old and new table and the reason" width="100%">

The preview opens with the counts: **5 moved · +5 arriving · −6 cancelled**.
Each moved guest shows their old table, new table and the reason. Lock a guest
to keep their seat and compare **Take A** with **Take B**. Nothing changes
until you choose **Apply this plan**, and **Undo change** restores the
previous plan.

### A hall map anyone can read

<img src="docs/readme/seating-plan.jpg" alt="Light mode with 40 numbered tables, the mandap and the guest list for Table 1" width="100%">

The **Seating plan** opens first. Use the sidebar to switch views or choose
**Light** or **Dark**. The top bar lets you search, filter by group or tag,
and add a guest. [Download the sample seating plan](docs/seating-plan.pdf)
for the map and a printable table directory.

<img src="docs/readme/dark.jpg" alt="The same seating plan in dark mode" width="100%">

<img src="docs/readme/seating-3d.jpg" alt="3D seating map: 40 tables with the mandap, dance floor, entrance and buffet; seats coloured by guest group" width="100%">

- **Mandap (stage), dance floor, entrance and buffet** are all on the map. Elders and infants are seated away from the dance floor speakers.
- Switch between **Groups** and **Age groups** colouring, and between **3D** and **2D**. A white dot marks an elder, a dark centre marks a child and a smaller seat marks an infant.
- Choose a table to list its guests, search with <kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>K</kbd>, swap two seats, or **Print plan** for a copy of the hall and guest directory.

### ❄️ Winter comfort

<img src="docs/readme/winter.jpg" alt="Warmth view: tables coloured Cold, Cool or Warm, two heaters placed, and the winter estimate showing the warmth score rising from 49% to 100%" width="100%">

Winter weddings get cold near the gate. Choose **Warmth** under the seating map to colour every table
**Cold**, **Cool** or **Warm**, from its distance to the gate, the corners and any heaters. A ❄ marks
cold tables where elders or infants sit. Tap to place heaters (or press **Place heaters for me**),
drag them around, and watch the **Winter estimate** update: shawls, blankets, extra heaters, and the
share of elders and infants at Warm tables (49% → 100% on the sample). It's a planning estimate, not
a measured temperature, and it never moves guests by itself.

**Winter comfort** in the sidebar opens this view, and the legend counts live, for example
"18 elders and infants at 9 cold or cool tables". If someone who needs a step-free table asks to sit
away from the entrance, and every step-free table is by the entrance, the preview says so and offers
**Add a heater near Table 1**. That opens this view with the heater already placed. Nobody is re-seated.

### 🌫️ Late arrivals

<img src="docs/readme/late-arrivals.jpg" alt="Late arrivals: tables with a LATE badge, and the panel with the wedding start, fog allowance and a travelling group reaching the venue at 7:40 PM, 40 minutes late" width="100%">

Winter fog delays trains and cars. Choose **Late arrivals** in the seat colours menu (planner only),
enter the wedding start, **your fog allowance, not a forecast**, and each travelling group: who, where
they arrive, when, and the drive time. The app works out when each group reaches the venue
(arrival + drive + fog) and how late that is, using full dates so arrivals after midnight work.
Affected tables get a **LATE** badge ("6 of 10 guests arriving about 7:40 PM") and a summary says
"22 guests at 3 tables arriving late. Hold their seats and serve them later." Change the fog
allowance and everything updates. It only shows information; nobody is moved.

### Your hall, drafted from photos

<img src="docs/readme/hall-photos.jpg" alt="My hall: a ballroom photo, Amazon Nova's draft of 3 rows of 6 tables, editable fields and a live 3D preview" width="100%">

Every venue is different. Under **Import guests → My hall**, add up to four
photos of the room. Amazon Nova counts the tables it can see and drafts rows,
tables per row and seats per table. You check every number. Anything not
visible in the photos (such as where the food is) is flagged for you to choose
instead of being guessed. The live preview updates as you edit, and the solver
seats guests in the hall you described. Photos are read once and never stored.

### Explore the guests

<table>
<tr>
<td width="68%"><img src="docs/readme/graph.jpg" alt="3D guest network of 400 guests clustered by group around the couple"></td>
<td><img src="docs/readme/phone.jpg" alt="The guest network on a phone"></td>
</tr>
</table>

- **Guest graph:** 400 guests and their links in 3D. **Small world** traces how any two guests are connected.
- **Guest list:** sort by name, group, family, age or table. Searching **Nani** finds Kamla Sharma.
- **Seat pass:** a 1080 × 1400 PNG for each guest with their table number, directions and a hall map.
- **Photo relay:** pairs tables for group-photo prompts at the reception.
- Works on a 360-pixel-wide phone without sideways scrolling.

## 🧩 How it works

> **The model interprets, the planner approves, the solver decides.**

```mermaid
flowchart LR
    A["💬 Family message<br/>English or Hinglish"] --> B["🧠 Amazon Nova drafts rules<br/>Strands Agents on Bedrock"]
    B --> C{"✅ Planner approves<br/>edits or rejects"}
    C --> D["🧮 Solver re-seats<br/>OR-Tools on Lambda"]
    D -- plan fits --> E["🗺️ New plan<br/>who moved and why"]
    D -- no fit --> F["⚠️ Clash explained<br/>old plan stays"]
    F -- change a rule --> C
```

The model only splits the message into requests and copies names as written.
**Code** matches those names against the guest list, so the model never
picks a guest or a table. Output that doesn't fit the rules format is retried
once. If Bedrock is unavailable, an offline phrasebook takes over and the
screen says so.

### Seating rules

| Never broken | Preferences, strongest first |
|---|---|
| One seat per guest, up to the table capacity | 1. Move the fewest existing guests |
| Mobility needs get a step-free table | 2. Keep each family at one table |
| Every rule the planner approved (together, apart, near or away from the entrance or food) | 3. Elders near the entrance, away from the speakers |
| | 4. Infants away from the speakers, with stroller space |
| | 5. Children near the food, away from the hot counter |
| | 6. Guests who share a tag sit together |

Each preference outweighs all the ones below it. The app reports a minimum
move count only when the solver has proved it. When no plan fits, it checks
seats first ("3 seats short"), then names a rule whose removal makes a plan
possible.

<details>
<summary><b>More on the solver</b></summary>

Above 150 guests, the first CSV import uses best-fit family packing with
reserved step-free seats. During changes, CP-SAT places guests under the hard
constraints and counts each unrestricted guest who has to move to make room.
A second pass refines the lower-priority preferences on up to 12 affected
tables; for large weddings those preferences have no global optimality
guarantee.

</details>

### Tech stack

| Part | Service | Job |
|---|---|---|
| 🖥️ Web app | React 19 + Vite on **AWS Amplify** | Workspace, hall maps (CSS and Three.js), graph |
| 🔌 API | **API Gateway** + **Lambda** (container) | Checks input, saves results, 10 requests/s limit |
| 🧠 Agents | **Strands Agents** + **Amazon Nova Lite** on **Bedrock** | Reads messages and hall photos; never picks a table |
| 🧮 Solver | **OR-Tools CP-SAT** in the Lambda image | Builds plans, finds clashes |
| 🗄️ Storage | **DynamoDB** | Guests, rules and plan versions; deleted after 7 days |

Everything runs in **ap-south-1 (Mumbai)**. No AWS keys are in the browser or
this repo: the API uses its IAM role, which can only use its own table, write
its own logs and call Nova Lite. A $5 monthly budget alert is set on the account.

## 💻 Run it locally

You need [uv](https://docs.astral.sh/uv/) and Node.js 22.12+. **No AWS account
is needed:** without one, the offline phrasebook reads messages.

```sh
uv venv --python 3.12 .venv
uv pip install -r backend/requirements-dev.txt
npm ci --prefix web

.venv/bin/python backend/dev.py          # Windows: .\.venv\Scripts\python.exe backend\dev.py
```

Open the URL Vite prints (usually http://localhost:5173). Press Ctrl+C to stop.
Local weddings are kept in memory and disappear when the API restarts.

<details>
<summary><b>Use Amazon Nova locally</b></summary>

The account needs Bedrock in `ap-south-1`. Amazon Nova needs no Marketplace
agreement, so it works on the AWS Free plan. Run `aws login`, then start the app as above.

| Setting | Default | |
|---|---|---|
| `SHAADI_MODEL_ID` | `apac.amazon.nova-lite-v1:0` | any Bedrock model or inference profile |
| `AWS_REGION` | `ap-south-1` | |
| `SHAADI_READER` | `bedrock` | `phrasebook` runs fully offline |

</details>

<details>
<summary><b>Import your own guest list (CSV)</b></summary>

Only `name` and `family` are required. Optional columns: `known_as`, `side`,
`age_group` (`infant`, `child`, `adult` or `elder`), `mobility_need`, `tags`
(separated by `;`), `group` and `notes`. A template is in
[`web/public/guest_list_template.csv`](web/public/guest_list_template.csv).
Bad rows are listed by line number and nothing loads until they're fixed.

</details>

<details>
<summary><b>Tests and checks</b></summary>

```sh
python -m pytest backend                 # solver, CSV, API, halls and the 40 message tests
npm run lint --prefix web && npm run build --prefix web

cd backend && python -m shaadi.message_eval                 # offline phrasebook: 40/40
SHAADI_LIVE_BEDROCK=1 python -m pytest tests/test_agent.py  # Amazon Nova Lite: 39/40
```

The 40 messages come from the PRD: 30 across the five rule types and 10 mixed,
unclear or unsupported, 22 of them in Hinglish. The pass mark is 36 exactly
right with no unclear name guessed.

Browser checks (Chrome, with the app running):

```sh
uv run --with playwright python scripts/check_workspace.py --url http://localhost:5173/
uv run --with playwright python scripts/check_twists.py --url http://localhost:5173/
```

To check the deployed site, also pass `--api <ApiUrl>/api` to `check_twists.py`.

</details>

<details>
<summary><b>Repo layout</b></summary>

```
backend/shaadi/        solver and rules core (no AWS dependency)
  solver.py            CP-SAT model and clash explanation
  hall.py              standard hall, custom halls and the dance floor
  hall_agent.py        Amazon Nova reader for hall photos
  agent.py             Strands + Amazon Nova message agent
  messages.py          offline English and Hinglish phrasebook
  wedding.py           plan versions, moves and reasons
  api.py               framework-free API handlers
  dynamo_store.py      DynamoDB storage for Lambda (7-day expiry)
backend/lambda_handler.py   AWS Lambda entry point
backend/server.py      local API with in-memory storage
deploy/                CloudFormation stacks and deploy.sh
web/                   React workspace, Three.js graph and hall maps
scripts/               browser checks and sample-plan freezer
```

</details>

## ☁️ Deploy to AWS

`deploy/deploy.sh` deploys everything to ap-south-1. It needs the AWS CLI v2
(`aws login`), Node.js, `zip` and `curl`. Docker isn't needed, because CodeBuild
builds the API image inside AWS.

```sh
./deploy/deploy.sh                 # full deploy, about 8 minutes
SKIP_IMAGE=1 ./deploy/deploy.sh    # web app or stack changes only
```

<details>
<summary><b>What the script does</b></summary>

| Step | What it does |
|---|---|
| `deploy/bootstrap.yaml` | ECR repository, S3 bucket for build sources (7-day expiry), CodeBuild ARM project, Amplify app |
| Image | Zips `backend/`, uploads it to S3, and CodeBuild builds and pushes the arm64 Lambda image |
| `deploy/app.yaml` | DynamoDB table with TTL, Lambda (2 GB, 29 s), HTTP API (10 req/s, burst 20, CORS for the site only) |
| Web app | `vite build` with `VITE_API_BASE=<ApiUrl>/api`, then an Amplify deployment |

</details>

## ✅ Progress

**Features (PRD v1)**

- [x] F1 Guest list upload
- [x] F2 First seating plan
- [x] F3 Visual hall map, with a dance floor and group colours
- [x] F4 Message to rules: phrasebook 40/40, Amazon Nova Lite 39/40 on the PRD tests
- [x] F5 Rule approval
- [x] F6 Re-seating with the fewest moves
- [x] F7 Change summary
- [x] F8 Clash explanation
- [x] Deployed on AWS: Amplify, API Gateway, Lambda, DynamoDB, Bedrock
- [x] Extra: custom halls drafted from photos by Amazon Nova
- [x] Extra: Winter comfort, with a warmth map, heaters and a winter estimate
- [x] Extra: "Keep away from" rules, with a heater offer when step-free access rules out a move
- [x] Extra: Planner, bride's side and groom's side views, with family requests the planner approves
- [x] Extra: Welcome screen and a start screen for each role
- [x] Extra: Late arrivals, with a fog allowance and Late badges on the hall
- [x] Extra: Voice input for family requests and family messages

**Submission**

- [x] Public repo with every commit made during the event
- [ ] Outsider test
- [ ] Demo video under 3 minutes, showing AWS in use
- [ ] Writeup listing the AI tools used

---

<sub>Every guest, name and portrait is invented. [Sample portraits](docs/sample-portraits.md) appear only in the fictional wedding.<br>
The ballroom in the hall-photos screenshot is the Puri Bali Grand Ballroom by Paradisus Bali, CC BY-SA 4.0, via Wikimedia Commons.</sub>
