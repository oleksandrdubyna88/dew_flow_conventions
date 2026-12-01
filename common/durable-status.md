---
id: "common.durable-status"
load: "conditional"
tasks: ["ui"]
paths: ["**/*.razor","**/webview/**"]
path_tasks: ["implement"]
---
# Durable status for actions that change state (MANDATORY)

A button or action that changes a status or starts a process shows the real current state after a reload, a navigation or F5. While work runs, show that (for example *Processing…*, disabled); when it ends, show the real final state; after a failure or a crash, never stay in the running state.

A local flag (`_busy`) is optimistic only. The source of truth is persisted on the server and read again on load.

1. Persist the in-flight state (`Queued`, `Running`) before the work starts, and the final state when it ends. The UI takes its label, badge and disabled state from the persisted status.
2. Work that can outlive the request runs in the background (a queue and a hosted `BackgroundService`). The endpoint persists `Queued`, enqueues, and returns `202`.
3. Update the UI without a manual refresh: push, or poll only while something runs, stop when idle, and stop safely on dispose.
4. On failure, leave the in-flight state and show the reason. A startup sweep ends rows that a crash left running, but only rows whose recorded owner (host, pid) is dead. Give swept rows a distinct `Interrupted` state; progress counters only grow.
5. Long work stays visible in the operator UI while it runs.
