# LiveBoard — Real-time Collaborative Kanban Board

LiveBoard is a real-time collaborative Kanban board (mini Trello clone) featuring a Laravel 12 API backend, React.js frontend, and WebSockets integration. When multiple users view the same board, changes (dragging cards, edits, additions, and deletions) sync instantly (within 1 second) across screens. It also displays real-time presence indicators of users viewing the board, protects against concurrent edit conflicts. 

---

## 🔑 Login Credentials

The database seeder automatically creates two users with access to a shared board (`Development LiveBoard`) so you can open two browser windows side-by-side(I used chrome and mozilla firefox.Edge is not supporting real-time updates.) to test live synchronization and concurrency alerts:

*   **User One (Owner):**
    *   **Email:** `user1@example.com`
    *   **Password:** `password`
*   **User Two (Member):**
    *   **Email:** `user2@example.com`
    *   **Password:** `password`

---

## 🛠️ Setup Instructions

### 1. Prerequisites
Ensure you have the following installed:
*   PHP 8.2+
*   Composer
*   Node.js (v18+) & NPM
*   SQLite (default) or MySQL

---

### 2. Backend Setup (`caxita_Machine_Test`)

1.  Navigate to the backend directory:
    ```bash
    cd caxita_Machine_Test
    ```
2.  Install dependencies:
    ```bash
    composer install
    ```
3.  Configure your environment:
    *   Copy `.env.example` to `.env`:
        ```bash
        cp .env.example .env
        ```
    *   By default, the `.env` is configured to use **SQLite** for zero-configuration testing.
    *   To use **MySQL**, uncomment and configure the MySQL section in `.env`, and create the database `caxita_liveboard` in your MySQL server.
4.  Generate app key:
    ```bash
    php artisan key:generate
    ```
5.  Run migrations and seed the database:
    ```bash
    php artisan migrate:fresh --seed
    ```
6.  Start the Laravel dev server:
    ```bash
    php artisan serve
    ```
    *(The backend will run on `http://localhost:8000`)*

---

### 3. WebSocket Server (Laravel Reverb)

LiveBoard is integrated with **Laravel Reverb**, a high-performance, first-party WebSocket server written entirely in PHP. It replaces Soketi to provide an exceptionally stable and **Node-free** real-time sync layer.

1.  Start the WebSocket server:
    ```bash
    php artisan reverb:start
    ```
    *(The Reverb server will start instantly and listen on port `8080`)*

---

### 4. Frontend Setup (`caxita_frontend`)

1.  Open a new terminal window and navigate to the frontend directory:
    ```bash
    cd caxita_frontend
    ```
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Start the React application:
    ```bash
    npm start
    ```
    *(The application will open automatically on `http://localhost:3000`)*

---

## 🌐 Architecture Overview

LiveBoard is structured as a decoupled Single Page Application (SPA):
*   **Authentication:** Managed via **Laravel Sanctum**. Users submit credentials to `/api/login` and receive a plaintext Bearer Token stored in `localStorage` and passed in the `Authorization` header of all subsequent Axios API calls.
*   **WebSockets:** Real-time communication utilizes **Laravel Reverb** (acting as a self-hosted Pusher alternative) and **Laravel Echo**. Echo connects to Reverb on port `8080`.
*   **Broadcasting:** Updates are dispatched using Laravel's `ShouldBroadcastNow` queue bypass to ensure sub-second delivery. The events are broadcasted to others (`toOthers()`) on a `PresenceChannel` named `board.{boardId}` to prevent the active dragging user from receiving duplicate updates.
*   **Edge Parity:** Integrated `localhost` domain parity for all frontend API calls and WebSocket Echo loops to bypass Windows Microsoft Edge loopback security zone blocking.
*   **Diagnostic Logger:** Integrated a `/api/log-error` telemetry endpoint to capture silent frontend Axios exceptions (e.g. browser-level CORS or Network blocks) directly in `laravel.log`.

---

## 🎯 Key Design Priorities

1.  **Robust Direct Access Controls (Database-Agnostic):** 
    Eloquent relationship exists checks generated complex SQL joins that failed to resolve under SQLite multi-user sessions, causing authorization errors for board members (User Two). We refactored all access checks to query the `board_members` pivot table directly (`DB::table('board_members')`), guaranteeing 100% robust, database-agnostic authorization.
2.  **Full-Stack Type Safety (Visual Redundancy Prevention):** 
    In event-driven collaborative apps, loose types can lead to duplicated cards. We cast route `$id` parameter strings to integers on the backend before broadcasting, and implemented type-safe `Number()` comparisons in the React frontend Echo listeners. This guarantees cards are correctly removed and moved on all screens, eliminating redundancy.
3.  **Concurrency Handling (Optimistic Locking):** 
    We implemented an `updated_at` validation check. When updating a card, the client sends the timestamp it last saw. If another user updated it in the meantime, the server returns an HTTP 409 Conflict. The client cancels the write, refreshes its panel with the server's state, and displays an alert toast.
4.  **Graceful Broadcasting Failures:** 
    Wrapped all broadcasting calls in backend controller methods inside robust try-catch blocks. Even if the WebSocket server goes down, the core database updates and API responses succeed seamlessly.
5.  **Aesthetics & Premium UX:** 
    Custom CSS variables support light/dark modes, glassmorphic panels, CSS-animated skeletons, drop-zone indicators, keyboard shortcut indicators (pressing `N` focuses card creation), and responsive layout grids.
