# This log contains all of the AI prompts used to complete the desired tasks

# Creating the UML Diagrams- 

Do not modify any of the existing files. Your job is to create documentation of the existing code base, by creating 2 PlantUML diagrams. For the first PlantUML diagram, create design/final/architecture.puml - a component diagram of the existing system, it should include:
the browser and the Next.js pages and components (src/app/, src/components/)
the tRPC API layer (src/trpc/routers/) and the shared logic in src/lib/ (for example ts, schemas.ts)
Prisma and the PostgreSQL database
arrows showing which layer calls which
For the second PlantUML diagram create design/final/data-model.puml - a class diagram of the existing Prisma models, from prisma/schema.prisma:
every model (Group, Participant, Expense, ExpensePaidFor, Category, ExpenseDocument, RecurringExpenseLink, Activity) with its main fields and types
the enums (SplitMode, RecurrenceRule, ActivityType)
the relationships with multiplicities, for example one Group has many Expense


The result of this prompt is that it created the requested PlantUML diagrams in their required spots. The diagrams appear to be correct but will be further valided later on. 

# Documenting section 1-

Do not modify any of the existing files. Your job is to start documenting using this template: docs/final/feature-plan.md, about 2–3 pages, using this outline:
## Feature plan: <feature name>

### 1. Existing system (Part A)
Architecture: design/final/architecture.puml, explained in one paragraph.
Data model: design/final/data-model.puml, explained in one paragraph.
Request trace: "add an expense" from the React form to the database,
naming the actual files.

### 2. Existing code I will change
The files involved (found with AI),
and one sentence on what each does.

### 3. Requirements
- FR-01 … FR-04: 3–5 functional requirements, each with an acceptance
  criterion (Given / When / Then)
- NFR-01: one nonfunctional requirement (e.g. existing features still work)
- Out of scope: what you will not build

### 4. Design
- Database: new model or field, and the migration name
- API: new or changed tRPC procedure(s) and their input validation
- UI: which page changes (sketch or screenshot)
- Sequence diagram: design/final/sequence.puml (UI -> tRPC -> Prisma)
Please fill out only section 1 of this template, for the UML diagrams read the files from the design/final folder and explain each in one paragraph. For the Request trace, you may read any files necessary and may also use the diagrams in the design/final folder.


The result of running this prompt is that it created a template for the feature plan. Additionally it filled out section 1 by explaining the contents of each of the diagrams and completing a request trace for the add an expense request/feature. 


# Creating rest of Feature Plan-

Do not modify any existing files other than docs/final/feature-plan.md. Do not write any code yet. Your next task is to finish the rest of the feature plan located at docs/final/feature-plan.md. This plan uses the template:

## Feature plan: <feature name>

### 1. Existing system (Part A)
Architecture: design/final/architecture.puml, explained in one paragraph.
Data model: design/final/data-model.puml, explained in one paragraph.
Request trace: "add an expense" from the React form to the database,
naming the actual files.

### 2. Existing code I will change
The files involved (found with AI),
and one sentence on what each does.

### 3. Requirements
- FR-01 … FR-04: 3–5 functional requirements, each with an acceptance
  criterion (Given / When / Then)
- NFR-01: one nonfunctional requirement (e.g. existing features still work)
- Out of scope: what you will not build

### 4. Design
- Database: new model or field, and the migration name
- API: new or changed tRPC procedure(s) and their input validation
- UI: which page changes (sketch or screenshot)
- Sequence diagram: design/final/sequence.puml (UI -> tRPC -> Prisma)

You are to only modify sections 2,3 and 4 since 1 is already completed. The new feature is Expense Comments. The minimum functionality of expense comments is: 	
On the expense edit page, participants can add and view short comments, each with the author's name and the time.

First, go through the code base and document the files that would be involved with making this change. For each file involved write a sentence that describes the files function. Next, for this feature create 3-5 functional requirements and for each create an acceptance criteria that describes the given, when and then . Additionally, create one non-functional requirement. As well as describe what is outside of the scope for this new feature. Finally, design the new feature. Include the databases changes, showing the new models or fields required and name any migrations needed. Include the API which will document new or changed tRPC(s) and their input validations. Include UI by sketching or screenshotting pages that will be changed by the new feature. Finally, include a sequence diagram of the feature using PlantUML at design/final/sequence.puml  and include the flow (UI -> tRPC -> Prisma).


The result of this prompt is that it finshed sections 2-4 of the feature plan document. It identified what files would need to be modified/added in order to impliment the feature. It created a set of testable Functional requirements and defined the scope of the new functionality (while describing what is not included). It provided the design of the new feature and created a sequence diagram describing the flow of the new feature. 


# Finding and Fixing any issues with feature plan-

Make no changes to any files. Read the feature plan and look for any inconsistancies or issues. Make suggestions if you find any issues but make no changes. 



Below is a numbered list that is based on your numbered suggestions, for each number make the specified changes (use the suggestions you gave if i do not specifically address it). For any number I do not include, consider the suggestion rejected and do not make the change. If you are unsure, ask before changing. 
#1 - Accept the behavior and update FR-05 and Out of Scope
#2 - Make the changes you suggested
#3 - Make the changes you suggested
#4 - Have the component make the call itself
#5 - Do not update the data model, document that it will not be updated
#6 - Cut the "reused without changing" table in section 2, but leave full Expense and Participant snippets in section 4 alone
#7 - Make the change
#8 - Make the change
#9 - Make the update that takes the browser option but clarify the API portion will still check


The result of the first prompt was a list of issues with the feature plan and a list of recommendations needed to correct the feature plan. The second prompt told the AI what recommendations I wanted to accept. The result of the second prompt was the feature plan being updated along with a small correction in the sequence diagram. 

# Documenting the issues and corrections of the feature plan

Can you put the review of the feature plan in a document in a review folder in the docs folder

The result of this prompt was the issues found in the feature plan review and what recommendations were accepted were placed inside of a document in the docs/review folder. 

# Implimenting the Expense Comment Feature

You are working in a GitHub Codespace on my copy of Spliit (Next.js, TypeScript,
tRPC, Prisma, PostgreSQL), on the current branch feature/<uniqname>-final.
Do not create branches. Do not commit or push.

Read docs/final/feature-plan.md, then inspect the files it lists.
Implement the feature exactly as planned:
- Follow existing patterns: tRPC procedures in src/trpc/routers, zod validation,
  shadcn/ui components, UI text in messages/en-US.json.
- If the feature needs new data, update prisma/schema.prisma and create the
  migration yourself (npx prisma migrate dev --name <name>). Never edit old migrations.
- Validate input on the server. Do not modify .devcontainer/.
- Write at least 3 Jest unit tests (*.test.ts next to the code) for the new
  logic, run them, and make them pass.
- Add an idempotent script "seed:demo" in package.json that creates a demo group
  with id "final-demo", 3 participants and a few expenses that show the feature.

Then run npm test and npm run check-types, fix any problems you caused, and
report what you changed and the test results. Do not claim a test passed unless
you ran it.

Finally, add a "Test results" table (requirement, test, pass/fail) to
docs/final/feature-plan.md, and list the files I need to commit.


The result of this prompt is that the feature was implimented accordingly to the feature plan. Additionally, all of the tests were ran and the results of all the testing was placed in section 5 of the feature plan.


# Finding and Fixing Issue Where /groups/final-demo not working on address 127.0.0.1:3000

How do i run the new changes

When I run the page, i do not see any groups

when i loaded the url i dont see any data

Yes, add allowedDevOrigins to next.config.mjs


The results of this prompts helped identify an issue where the feature could not be reached at 127.0.0.1, only at localhost (even though they are pretty much the same location). The last prompt updated the allowed origins to allow the feature to work and be reachable at 127.0.0.1 for convience sake (since the port listing links to 127.0.0.1).
