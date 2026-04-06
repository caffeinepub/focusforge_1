# FocusForge

## Current State
App has Home (timer), Recall, and Dashboard views. Sessions are stored in localStorage with topic, completedAt, durationMinutes.

## Requested Changes (Diff)

### Add
- Revision reminder system: after each completed session, the topic is scheduled for review 1 day later
- A "Due for Review" section on the Dashboard showing topics whose review time has passed (>= 24h since completedAt)
- A badge/count on the Dashboard nav indicating pending reviews
- Ability to mark a topic as "reviewed" (dismisses it from the due list)

### Modify
- DashboardView: add a new card above Recent Sessions showing due-for-review topics
- HomeView nav: show a badge on "Dashboard" link when reviews are pending

### Remove
- Nothing removed

## Implementation Plan
1. Add helper functions: `getDueTopics()` filters sessions where `completedAt` was >= 24h ago and topic hasn't been marked reviewed
2. Add `reviewed` localStorage key storing an array of `completedAt` timestamps that have been reviewed
3. Add `RevisionReminders` component that renders a card with due topics and a "Mark Reviewed" button per item
4. Integrate into DashboardView above recent sessions
5. Show a numeric badge on the Dashboard nav link in HomeView when due count > 0
