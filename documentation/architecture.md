# BEE Project – System Architecture and Technical Documentation

> **Purpose:** This document explains the architecture and major workflows of the BEE Quiz Platform.
>
> **Verification note:** Check each workflow, technology, endpoint, model and integration against the current source code before submission. Update any diagram that does not match the implementation.

## 1. Project Overview

The BEE Quiz Platform is a web application that provides students with a platform to access and attempt quizzes. The application includes user authentication, quiz-related functionality, score tracking and dashboard features.

The project uses a client-server structure:
- **Frontend:** Presents the user interface and handles user interactions.
- **Backend:** Receives API requests and executes application logic.
- **Database:** Stores application data.
- **Supporting services:** Handle functions such as email delivery where configured.

## 2. Technology Stack

Confirm exact versions and active integrations from the current `package.json`, server configuration and environment files.

| Layer | Technology |
|---|---|
| Frontend | React |
| Frontend language | TypeScript |
| Frontend build tool | Vite |
| Backend runtime | Node.js |
| Backend framework | Express.js |
| Backend language | TypeScript |
| Database | MongoDB |
| Automated testing | Jest |
| Component testing | React Testing Library |
| Version control | Git and GitHub |
| Deployment configuration | Render configuration (`render.yaml`) |

Add other libraries only if they are present and used in the current implementation.

## 3. High-Level System Architecture

The application follows a client-server architecture. The frontend communicates with the backend through HTTP API requests and receives responses, typically in JSON format.

### Main components

- **User:** A student or administrator interacting with the application.
- **Frontend:** React pages and reusable UI components.
- **Backend:** Express application that exposes API endpoints.
- **Routes:** Map incoming requests to backend handlers.
- **Middleware:** Performs request-processing tasks such as authentication or validation, where implemented.
- **Controllers:** Handle API requests and responses.
- **Services:** Contain reusable application logic, where implemented.
- **Models / database layer:** Interact with MongoDB.
- **Email service:** Sends OTP or other email notifications if configured.

### Request flow

1. A user performs an action in the frontend.
2. The frontend sends a request to the relevant backend API.
3. The backend route directs the request to the appropriate handler.
4. Middleware and controller logic process the request as applicable.
5. The backend accesses services or the database when required.
6. The backend returns a response to the frontend.
7. The frontend updates the interface based on the response.

## 4. Frontend Architecture

The frontend is built using React and TypeScript. React supports a component-based structure in which pages are assembled from reusable components.

### Frontend responsibilities

- Display the landing page and application navigation.
- Provide registration and login interfaces.
- Collect and submit user input.
- Display the dashboard and quiz-related screens.
- Show API success and error responses.
- Manage interactive UI state.

### React concepts

- **Components:** Reusable parts of the user interface.
- **Props:** Data passed from a parent component to a child component.
- **State:** Data that can change while a component is in use.
- **`useState`:** React Hook for managing component state.
- **`useEffect`:** React Hook for handling side effects.
- **React Router:** Provides client-side navigation between pages, where configured.

## 5. Backend Architecture

The backend uses Node.js, Express and TypeScript. Its code is organised into modules so request routing, request handling and other responsibilities can be maintained separately.

| Layer | Responsibility |
|---|---|
| Routes | Define API endpoints and connect them to handlers |
| Middleware | Perform request checks and shared processing |
| Controllers | Handle requests and construct responses |
| Services | Encapsulate reusable business logic, where present |
| Models | Define or access application data structures |
| Configuration | Set up shared resources such as database connections |

Refer to the actual `server/src` files when explaining the exact route → controller → service → model flow. Do not describe a layer as active if it is not used by the implementation.

## 6. Database Architecture

The project is configured to use MongoDB. The backend uses its data-access/model layer to store and retrieve application information.

The repository includes model files associated with:
- **User:** User and account information.
- **Question:** Quiz question information.
- **Score:** Quiz score or performance information.

Verify each model's actual fields, relationships and persistence behaviour in the source code before presenting a schema or claiming which fields are stored.

## 7. Authentication Overview

The application includes registration and login functionality. The frontend sends authentication requests to the backend and displays the resulting status to the user.

Where email OTP is enabled, the backend coordinates OTP generation/verification and email delivery through the configured email service.

### General OTP flow

1. The user enters the required registration or login details.
2. The frontend sends the relevant request to the backend.
3. The backend processes the request through its authentication logic.
4. The email service sends an OTP when the relevant flow requires it.
5. The user enters the OTP in the frontend.
6. The frontend sends the OTP for verification.
7. The backend returns a success or error response.
8. The frontend displays the appropriate result.

The exact order of account creation, OTP storage, OTP verification and database writes must be checked in the authentication controller and service code.

## 8. Registration and OTP Sequence Diagram

The following image illustrates the intended interaction between the user, React frontend, Express backend, email service and MongoDB during registration.

![Registration and OTP Sequence Diagram](./images/registration-otp-sequence.png)

**Implementation check:** Confirm the actual API names, when the OTP is generated, where it is stored, when the user record is created, and whether MongoDB is accessed during OTP verification. Update the diagram if the code follows a different sequence.

## 9. Quiz Execution Workflow

The following image illustrates the quiz journey from opening the quiz module through selecting options, answering questions, submitting the quiz and viewing the result.

![Quiz Execution Workflow](./images/quiz-execution-workflow.png)

**Implementation check:** Confirm how quiz options are sent to the backend, how questions are retrieved, where answer evaluation and score calculation happen, and whether scores are persisted. Adjust the diagram to match the actual implementation.

## 10. Testing Architecture

Jest and React Testing Library are used for frontend component testing.

The current reported frontend test suite covers the Landing Page and Login Page.

| Page | Test cases |
|---|---:|
| Landing Page | 6 |
| Login Page | 8 |
| **Total** | **14** |

### Testing concepts

- **Jest:** Runs the automated test suite and provides assertions and mocking utilities.
- **React Testing Library:** Helps test rendered React components and user-facing behaviour.
- **Mocking:** Replaces a dependency or function with a controlled test implementation.
- **Assertions:** Check whether the observed result matches the expected result.

Update the test count if the suite changes. Passing tests verify only the behaviours covered by those tests.

## 11. Git and Version Control

Git and GitHub support version control and team collaboration. Feature branches allow contributors to work on changes separately before review and merge.

```bash
git clone <repository-url>
git checkout -b <branch-name>
git status
git add documentation/
git commit -m "Add project architecture documentation"
git push -u origin <branch-name>
```

A Pull Request can be opened so teammates can review changes before merging them into the shared branch.

## 12. Deployment

The repository contains a `render.yaml` configuration file. Explain the actual deployment setup using that file and the current hosting configuration.

Before the viva, verify:
- Which services are deployed.
- The build and start commands.
- Required environment variables.
- How the frontend reaches the backend in the deployed environment.
- Whether the database is hosted separately.

Do not include secret values, API keys, passwords or database credentials in this document.

## 13. Conclusion

The BEE Quiz Platform is organised as a client-server application. The frontend handles the user interface and user interactions, while the backend exposes APIs and processes application requests. MongoDB is used for data storage, and automated frontend tests help verify selected user-facing behaviours.

Maintain this document alongside the code so that its diagrams and explanations remain consistent with the implemented system.
