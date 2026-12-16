# scalableAnnotations — founder guide

This is an initial local operational release. It combines company records, configurable Claude employee identities, a durable queue, a workflow engine and an original virtual office. It does not yet implement every capability in the full specification.

Claude execution remains **disabled**. The founder chose to perform subscription login and billing checks after the build review. You can inspect records and explicitly simulated workflows before enabling genuine requests. The existing Kuchu Puchu Dot remains the permanent COO; its portal currently uses manual handoffs.

## Open your workspace

From the project directory, run `npm run dev` and open http://127.0.0.1:3000. Enter the private founder access code printed in the startup terminal. The launcher starts the web app and a separate worker. Use Ctrl+C or `npm run stop` to stop them together.

On a clean computer, install the pinned dependencies first as described in [SETUP.md](SETUP.md). Consult [PROJECT_STATUS.md](../../PROJECT_STATUS.md) for the observed checks.

Keep the access code private. It is a founder administrative session, not a scoped employee or COO login. Closing the browser does not stop the persistent worker.

[FILE_STRUCTURE.md](../../FILE_STRUCTURE.md) shows where company records, deliverable versions, execution attempts, exports and backups belong. Use the Deliverables view to open accepted work; a partial-output file is not a completed assignment.

## Start from Overview

Select **Needs attention** to see decisions waiting for you. Choose **Operations console** to follow a run or **New project** to open a brief. The compact office shows the recorded workforce and links to the full office.

- **Pin your most-used destinations.** Under **Quick access**, choose **Edit**. Find a page, project, person, task or file and select the result. Select an existing pin to remove it. **Save** keeps up to six shortcuts in this browser. **Reset** prepares the default list, and **Cancel** discards unsaved edits.
- **Create from any page.** Use **Create task** for an assignment. The down arrow on its right opens **Quick create** for assignments, projects, hires, departments and company knowledge. On a small phone, tap **+** for the assignment or the arrow for the menu.
- **Jump to a record.** Press **⌘K** on Mac or **Ctrl+K** elsewhere. Type a name, use the arrow keys and press **Enter**. Press **Escape** to close search.
- **Find decisions.** Select the bell or search for **Founder approvals**. You can also pin the queue in **Quick access**.
- **Toggle navigation.** Press **⌘B** on Mac or **Ctrl+B** elsewhere. On a phone, **Escape** closes the drawer and returns focus to its button. Opening a page from the drawer moves focus into the page.

## Change the workspace appearance

Open **Appearance** on sign-in or in the top bar. On small phones, open the navigation drawer and find **Appearance** above Settings. Choose **Sapphire**, **Aurora**, **Graphite**, **Monochrome**, **Sea Glass**, **Arctic Tide** or **Sage Mist**. Sapphire is the default unless you already saved a choice.

Aurora pairs deep blue with teal buttons in light mode and aqua buttons in dark mode. Its subtle violet accents extend to all four office floors. Graphite combines a neutral workspace with persimmon buttons. Monochrome uses the same grays with carbon or snow buttons and a black-and-white pavilion. Status indicators keep their colors.

Use the sun or moon button to switch between light and dark modes without changing your palette. The banner shows the pavilion in daylight or at dusk. Turn **Frosted glass** off for solid panels. System settings that reduce transparency or force colors take priority. These choices apply to this browser only.

## Go straight to a team or project

- Under **Team distribution**, select a department to open its employee directory. Choose **Floors** and select a floor to open the map. The department chart counts employees, while the floor chart also includes the founder and the COO.
- In **Workforce**, switch between portraits and a compact list. Use **Organization** to inspect reporting lines. Employee profiles link to the desk, manager and assigned work.
- In **Projects**, find a project by name and open the tasks that need attention. Expand a Task board column to focus on one stage of work. The address retains the filters.
- In **Deliverables**, group files by project or open the unassigned group. Switching views leaves the stored files and version history in place. In **Quality center**, search the review evidence or narrow the results to critical issues.

## Find your way around

| Area | What you can do now |
| --- | --- |
| Overview | Inspect Team presence, recorded work metrics, recent assignments and company events. The compact office can follow activity or show a selected floor. |
| Operations console | Follow one run on a single screen: its readings, the work library, the office, a timeline, assignments, progress, token use, checks and files. |
| Virtual office | Switch building floors, pan, zoom, fit, select a colleague across floors and inspect the Team desk. Arrange desks relocates workstations; Preview activity opens a separate fictional illustration. |
| Workforce | Search/filter employees, hire from approved templates or manual custom roles, bulk hire, edit configurations, pause, duplicate and archive. |
| Organization | View protected executives and department membership; create departments. Change reporting relationships from employee configuration. |
| Projects | Group assignments by objective and milestone. Track due dates, progress and saved outputs. |
| Task board | See active work, with a short list of recently closed work. Combine status, project, milestone and assignee filters. Inspect recorded context and routing, create an assignment or cancel unfinished work. |
| Workflow studio | Build/edit a graph, configure stage employees and quality policies, validate, save, import/export and start an explicitly simulated or enabled genuine run. |
| Quality center | Inspect review evidence, record a founder decision with an optional note and revisit it in History. |
| Deliverables | Open a saved output, browse its recorded versions and reviews, download the selected file or follow its source assignment and project. |
| Work library | Every run and one-off task, filed by project with its own cover and number. Mark work as done, download its folder, reopen it, and see what was approved. |
| Company knowledge | Add company guidance and mark it approved for context assembly; search stored text. |
| COO executive portal | Copy a structured company briefing for your existing Kuchu Puchu conversation. There is no verified direct Dot connection. |
| Model intelligence | Choose a deterministic routing policy, inspect recorded model choices and see the tokens each person used. Remaining subscription balance and token savings are unavailable. |
| Company settings | Check official CLI login status, manage execution/concurrency/pause controls and choose the interface theme. |

## Follow a run in the operations console

Before the first run, preview a saved workflow, see its staffing plan and open it in Workflow studio. Opening a workflow leaves execution unchanged. During a run, use **Inspect stages** to isolate a stage or choose **All stages** to restore the full history. Use the issues filter to examine findings.

Open **Operations console**. It shows the run in progress, or the latest run when nothing is running. Choose another from the list beside the name at the top, or from **Work library** on a wide screen. Every panel switches to that run, and it stays selected while records update, after a reload and in a copied address.

Each run keeps its own cover picture and number, so two runs of the same workflow are easy to tell apart. The strip under the name shows the stages finished, the people involved, the working time, the tokens used, the fullest context and the checks passed.

Select an assignment to highlight it in the other panels. When it finishes, the console opens **Closed assignments** so you can still see it. A saved console link to a completed or cancelled assignment also opens that list. Drag the line between two panels to resize them, or focus the line and use the arrow keys. **Collapse** folds a panel to a narrow strip. This browser remembers the layout.

**Focus mode** hides the sidebar and top bar. Choose **Exit focus** or press **Escape** to return. In focus mode, **Full screen** also hides the browser's own bars. On a laptop the side panels become tabs. On a phone every panel is a tab, and the run summary and **Emergency stop** stay at the top.

**Timeline** shows who worked when, with one row for each person. Long idle periods are cut short and marked. **Usage** splits the tokens Claude reported into new input, saved to cache, read from cache and written back, and shows how full the largest context was. The worker records these numbers for each attempt. Work that ran before recording began shows a striped estimate, labeled as an estimate.

If a run stopped, **Run progress** begins with the failed rule, the owner, and links to the refused file version and the original. **Deliverables** states whether the files are released. They are available only after you approve the exact versions.

## Stop all work

Choose **Emergency stop** and confirm **Stop everything**. The notice then reports what the records show:

| Notice | Meaning |
| --- | --- |
| Stop recorded, waiting for the worker | The request is saved. The worker has not answered yet. |
| Stopped, worker confirmed | The worker has reported back since the request. |
| Stop recorded, worker not responding | The worker is offline, so nobody has checked that every process ended. Check the terminal before you continue. |

**Clear stop** removes the stop. The queue stays paused and Claude execution stays off until you turn them on again.

## Finish a piece of work

A run that has ended stays on your working screens until you say it is done. Choose **Mark as done** in the operations console, the work library or the run history in **Workflow studio**. You can name the folder and download it straight away.

Finished work then leaves the overview, office, task board, quality center, deliverables and run history. It stays in the **Work library** with every record. Nothing is deleted. Marking work as done does not approve or release any file.

If assignments or approvals are still open, the dialog lists them and asks you to confirm that they can be cancelled. Choose **Reopen** in the work library to bring the work back to your working screens. Cancelled assignments stay cancelled.

**Download folder** saves a ZIP file on your computer. It holds the latest files, earlier versions in their own folder, the reviews and a Read me with the result, the release status and a checksum for each file. You can download a folder before or after marking the work as done.

## Find past work in the work library

Choose **All**, **Current** or **Finished** to narrow the shelves. The **Work library** files each run and one-off task under its project. Work without a project is under **Standalone work**. Each row shows the status, date, task count and latest activity. Expand a row for its stages, or select its name to open the full record.

Search by project, run name or a task ID such as `SA-AABEF`, and filter by status or date. In a run, open a task to see its owner, outcome, every attempt, corrections, findings and exact file versions. Corrections stay under the original task. **Completed** means the work finished. **Approved by you** appears only on the exact file versions you approved.

A run keeps its own address, and the list returns to the same search and run when you come back. The library reads the existing records. It does not move or copy files.

## Search and open a record

Choose **Search workspace**, or press **⌘K** on Mac or **Ctrl+K** on other keyboards. Search by title, colleague, skill or status. Use a category to narrow the results to tasks, projects, people, deliverables or pages. Deliverables are searchable by metadata such as creator or project. Opening a result takes you to its saved record.

Choose **Actions** to create an assignment, start a project, hire employees, add a department or add company knowledge. Selecting a command opens the corresponding form. Use the arrow keys to move between matches, **Enter** to open one and **Escape** to close search.

## Inspect the office team

The numbered floor buttons show the floors and their seat counts. With the buttons focused, press **Left** or **Right** to switch floors and **Home** or **End** to jump to the first or last floor. On small screens use the **Office floor** selector.

The office groups people by their departments and executive roles.

| Floor | View |
| --- | --- |
| 1, Company studio | Operations, business, creative and finance employees; fallback for other departments. |
| 2, Engineering studio | Engineering and automation departments. |
| 3, Research & data lab | Research, intelligence, data and quality departments. |
| 4, Executive & boardroom | The human founder and permanent existing-Dot COO. |

Look for the material samples in Company studio, the robot arm in Engineering, the specimen case in Research, and the boardroom table in Executive. The lighting control switches between daylight and evening.

Only occupied groups appear. These are views derived from existing departments; there is no separate floor creation or employee-floor assignment editor. Custom department names/IDs are classified by recognized keywords, otherwise they appear in Company studio. Transferring an employee's department can change their floor view. Choosing a floor changes neither their role nor saved desk coordinates.

The selected floor appears in the URL, for example `/office?floor=engineering`, and is remembered in this browser. Reload and Back/Forward retain valid floor choices. A missing or invalid floor falls back to a remembered valid choice, otherwise the first populated staff floor or remaining occupied view. **Arrange desks** and **Finish arranging** preserve the selected floor.

Open **Room directory** to search by room, floor or colleague. Expand a room to see its assigned desks. **Show on map** switches floors and centers the room. Selecting a colleague opens their Team desk. The directory stays available when the browser cannot draw the map.

Select a colleague on the floor, through the focus control or from **Team desk**. The office stays open and highlights the selected colleague. Team desk shows their department, reporting relationship and recorded current assignment, including its state, stage, chosen model when available and any recorded blocker. Expand **Assignment brief** to inspect its instructions and recorded configuration version. An employee with no active work is shown without an invented task.

In Team desk, choose **Whole team** to search across floors or **This floor** to search the current floor. Search by name, role or department, or filter ready employees, Claude work, simulations, attention items, paused/suspended employees and executives. Selecting or locating a person on another floor switches to that floor before focusing their desk. **Show on floor** also brings the floor into view; **Open profile** opens their full employee record. On narrow layouts, the **Team desk** button jumps to the roster below the floor. Kuchu Puchu's selected record continues to identify the existing Dot and its manual handoff status.

To investigate a blocker, choose **Needs attention** in Team desk and select a colleague. Read **Recorded blocker**, then open their **Activity timeline** below the assignment. Entries appear newest first. Use the assignment selector to follow earlier work or choose **All activity**. The timeline shows saved starts, retries, interruptions and reviews. Where available, a review opens the exact file version. A blocker from an older record can have a reason without a timestamped event.

On the floor map, a branch marks a colleague whose queued assignment is waiting on another task. A shield marks a colleague with output awaiting your approval. Select the marker or the desk to see every affected assignment. **Waiting on tasks** lists each unfinished prerequisite, its owner and its current status, including work on another floor. You can also find these colleagues using the Team desk filters or the room directory.

Choose **Review output** at either the creator’s desk or the desk waiting on their output. Read the saved version, add a decision note if needed, then choose **Approve** or **Request changes**. Approving releases dependent work once its other prerequisites are complete. Requesting changes leaves dependent work waiting. The markers update as decisions and task statuses change.

Choose **Arrange desks** and drag a colleague, or select them in Team desk and enter their desk coordinates. Choose **Finish arranging** to return. To move the camera, drag the floor or focus the map and use the arrow keys. Pinch or Ctrl-scroll to zoom. Press Home to fit the floor.

Working indicators use recorded assignments, current permissions and execution liveness. A disconnected worker or expired execution lease is shown as last recorded work rather than an actively working colleague. Genuine and simulated counts stay distinct. Subtle production/review/audit motions describe the assignment stage; they do not claim that external tools were used.

## Preview office activity

Choose **Preview activity** for a separate illustration with fictional people. The dialog is labeled **Simulated preview** and proceeds through queued, production, independent review, final check and complete stages. It creates no company assignments or files and makes no AI requests.

Use **Pause preview**, **Play preview** or **Replay** to control the short sequence. With reduced motion enabled, **Next step** advances it manually. Closing the dialog removes its local preview state. This illustration does not demonstrate genuine Claude execution or start work for your employees.

## Hire and configure an employee

1. Open **Workforce → Hire employees**.
2. Choose an approved role template. For a custom designation, provide complete responsibilities and skills yourself; automatic AI role proposals are not available yet.
3. Supply a name or leave it blank for a local realistic name. Choose count, department, manager, employment type, personality and model preference.
4. Review responsibilities and skills, then select **Approve & provision**.
5. Open the employee profile and inspect its generated instructions and readiness information.

Provisioning uses deterministic role templates and configuration logic without a model request. Employee records have unique identities, histories and workspaces. Configured skills describe how the employee is instructed; practical expertise is not proven until genuine assignments and independent reviews have been observed.

To promote or transfer someone, open **Edit configuration** and update the designation together with responsibilities, skills and approved instructions. Title changes do not automatically grant security permissions. Changes create a new configuration version. Existing task snapshots remain recorded; current security revocations can still stop execution. Version restoration preserves the history and does not silently reinstate revoked access.

**Workforce** and the overview show active employees against the goal of ten. The CEO and COO are counted separately; **Team desk** lists them alongside employees, so its total is two higher.

Archive an employee when they leave the active workforce. Completed work and historical records are preserved. The founder and permanent COO are protected executive records; another employee cannot take the COO designation.

## Plan a project with milestones

Open **Projects**, choose **Open project**, then **Add milestone**. Give it a name, an optional due date and a description. An open milestone shows when its date is due today or overdue. Use **Edit** to change the date, mark it reached or missed, cancel it, or reopen it.

Expand a milestone to link an existing project assignment. In **Create assignment**, select its project to see the matching milestone choices. Progress counts completed assignments against all assignments linked to the milestone. Simulated assignments are labeled. Setting the milestone status is a separate founder decision. Removing a milestone keeps its assignments in the project.

Select the completion count to see the linked work on **Task board**. Combine project, milestone, assignee and status filters, then copy the address to reopen that view. Creating an assignment from a filtered board carries its project, milestone and eligible assignee into the form.

## Split a project into sections

Use a project brief when several producers work on one deliverable. Open the project, choose **Add brief**, and fill in the goal, the evidence producers may use, the deliverable and the pass criteria. Add one section for each production slot in the workflow, each with its own owner. A word limit, format and required headings are optional.

In **Workflow studio**, select the project under **Project for this run**. The **Assignment map** lists every section, its owner and its automatic checks. If something does not match, the map says what to correct and the run cannot start.

A file that breaks its own word limit, format or headings is stopped before review. Open the blocked assignment to read the failed rules, then choose **Retry assignment** to return it to its producer. Each assignment has two attempts in total. If both fail, cancel the run and adjust the brief.

Editing or removing a brief affects new runs only. Use **Edit brief → Remove brief…** to go back to the project objective alone.

## Create an assignment

Open **Task board → Create assignment**. Give the task a concrete objective, supplied evidence, required output format and acceptance criteria. Choose an employee or allow skill-based selection, and optionally select a project and milestone. Review the simulation setting before creating work.

The initial genuine runtime accepts supplied text and produces text/JSON documents. Claude tools are disabled. Employees cannot browse independently, inspect arbitrary files, run shell commands, build software or send external communications. Supplying a software-engineer title does not enable those tools. Split oversized inputs and state limitations clearly.

The assignee preview uses the same skill, readiness and workload checks as assignment creation. Start typing a required skill to see configured choices. If a manual assignee lacks a required skill, **Use automatic match** is available when someone else qualifies. The match is checked again when you create the assignment.

Set **Queue timing** to **Hold for later** to save work for release. Open the assignment and choose **Queue now** when it can start. For queued work, **Hold assignment** takes it out of the queue before a worker starts it. **Queue priority** controls the order of eligible assignments across the company. Lower numbers run first, and older assignments win a tie. A change in priority applies to waiting work.

Under **Dependencies and approval**, open **Choose prerequisites** to select the assignments that must finish first. You can search by title, person or project and select work from another project. The worker starts the new assignment only after every prerequisite is complete. While it waits, other eligible work can run. Open an assignment on the board to follow links to its prerequisites or the assignments that depend on it.

Select **Require my approval** when creating an assignment whose output you want to sign off. Open **Review saved output** on the finished draft to inspect the exact file version in **Quality center**. Approving completes the assignment and lets dependent work proceed when its other prerequisites are complete. To request a correction, enter a decision note and choose **Reject**. Open the assignment and choose **Retry assignment** to produce a new version for approval. You can read both decisions in **History**.

Use the task dialog to inspect original instructions, acceptance criteria, routing reason and the recorded prompt/configuration version. A queued task has not executed. A failed, blocked or quota-limited task is not successful delivery. Inspect its actual reason before retrying or changing the configuration. If you have used all attempts or the workflow is complete or cancelled, the dialog explains why **Retry assignment** is unavailable.

## Build and test a workflow

The current **Local graph editor** is a fallback because React Flow could not be installed in the restricted dependency environment. It uses actual saved workflow records and backend execution actions.

1. Open the seeded production → review → audit workflow, or create a new workflow.
2. Add a project brief, assignment stages, optional review/audit/validation/approval/merge stages and one deliverables node.
3. Select each employee stage. Configure count, manual employees or automatic matching, required skills, instructions, acceptance criteria and model preference.
4. For review/audit stages, select unanimous/majority policy and bounded correction rounds. Keep creators, reviewers and final auditors independent.
5. Connect an output port to another node's input, or use the stage inspector's connection selector. Drag nodes to rearrange; use undo/redo, fit and arrange as needed.
6. In **Workflow settings**, choose the priority for assignments generated by this workflow. Use **Follow available capacity** or limit a run to one or two simultaneous assignments. Company and employee limits still apply. Review graph checks and **Save workflow**. The server validates again. Export JSON to keep a workflow copy; importing replaces the open draft, not an existing run.
7. Use **Project for this run** to file the generated assignments and outputs under a project. Leave **Simulated execution** checked and choose **Run simulation** for an orchestration check. Run history records the project and the workflow settings used for that run.
8. Inspect execution history, task states, review evidence, approval gates and deliverables. A simulation exercises the local system and does not demonstrate Claude's actual work quality.

The seeded example uses five creators, three reviewers and two independent auditors with a founder gate. Workflow runs keep a snapshot of the saved graph. Editing the template does not rewrite an existing run. Conditional branches, schedules, arbitrary tool nodes and natural-language team planning are not implemented.

## Review and approve work

Open a file in **Deliverables** to read its saved plain text. **Version history** on desktop and the **Version** selector on phones list revisions with a recorded checksum. Selecting a revision updates the address, so reopening or sharing the local link shows the same version. **Download vN** retrieves that revision. If the saved file is missing or fails verification, the preview reports the error.

**Reviews for vN** shows the verdict, score and any defects for the selected revision. Use **Source records** to open the creator, assignment or project. The assignment and project also link back to their saved outputs.

In **Quality center**, use **Pending** to inspect a founder gate and add an optional decision note before approval or rejection. **History** shows the outcome, time, note and file versions behind the decision. When a later revision invalidates a recorded approval, its previous decision and note remain visible if available. **Recorded version unavailable** means the stored evidence cannot identify the applicable file.

At a founder gate, inspect the relevant deliverables before approving. Approval is tied to the recorded content versions; later content changes invalidate stale evidence. Reject work when corrections or evidence are missing. Simulated approvals do not constitute production acceptance.

## Use company knowledge and Kuchu Puchu

Add operating procedures or reusable guidance through **Company knowledge**. Approved scoped records are included by the deterministic context assembler with a bounded record count. This is not semantic/vector search or unlimited institutional memory.

In **COO executive portal**, copy a fresh briefing into the existing Kuchu Puchu Dot conversation. Review its recommendations as founder and apply authorized changes through this app. The portal does not connect a generic GPT replacement or send the briefing automatically. No private tokens or browser cookies should be pasted into the app.

## Enable genuine Claude work later

Do this only after reviewing the build and completing the founder's chosen account setup. Follow [SETUP.md](SETUP.md) and [COST_AND_USAGE.md](COST_AND_USAGE.md): use Claude's official subscription login, disable usage credits/extra usage and auto-reload in the account settings, check status and confirm those settings before enabling execution.

The application cannot independently verify the account's usage-credit setting. Its checkbox records your attestation. No paid API fallback is implemented. Begin with one small text assignment, inspect the actual result and pause on authentication, quota or permission failures. No genuine Claude assignment was completed during this implementation checkpoint.

For stopping, backup and restoration, follow [BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md). Backups contain private operational information and the access code; do not share them as demo files.
