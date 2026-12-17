# YouTube Player & Progress Tracking: Verification Checklist & Manual Test Guide

This document outlines the testing protocol and verification checklist for the YouTube Player progress tracking, playlist resumption, idempotency, keyboard navigation, and error resiliency in Atheneum Study Hub.

---

### Test Scenarios

#### 1. Resume Test (Single Video & Playlist)

- **Objective**: Verify that playback resumes from the exact saved second and playlist index.
- **Single Video Steps**:
  1. Open a video material and play for 45 seconds.
  2. Pause or navigate to another page (triggers save).
  3. Re-open or refresh the video material.
  4. **Expected Result**: Header displays `"Resuming at 0:45"`. Player automatically seeks to second 45 on load.
- **Playlist Steps**:
  1. Open a playlist material.
  2. Navigate to video #3 in the playlist and play for 30 seconds.
  3. Close or reload the tab.
  4. **Expected Result**: Header displays `"Resuming at video #3 (0:30)"`. Both the JS player and standard iframe fallback resume from video index 2 (`index=2&start=30`).

#### 2. Pause Test

- **Objective**: Ensure progress is saved immediately when playback is paused, but periodic timer writes stop while paused.
- **Steps**:
  1. Play a video from 1:00 to 1:20 and press Pause (or spacebar).
  2. Inspect network/storage updates.
  3. Leave the player paused for 30 seconds.
  4. **Expected Result**: A save request is made upon hitting Pause (second 20). No further timer writes occur every 10 seconds while the video remains in the `PAUSED` state.

#### 3. Skip Ahead (< 3s vs >= 3s)

- **Objective**: Prevent unnecessary database writes when position changes by less than 3 seconds, but save when scrubbed forward/backward.
- **Steps**:
  1. While playing at 0:10, let it play to 0:12 (delta = 2s).
  2. Verify that minor 2-second delta writes are skipped.
  3. Scrub playback from 0:10 to 1:40 (delta = 90s).
  4. **Expected Result**: Writes with `< 3s` difference are skipped. Position scrub of `>= 3s` triggers a progress update.

#### 4. Finish / Watched Rule Test

- **Objective**: Prevent premature completion when paused or skipped near the end, and enforce completion only on `ENDED` or `>= 95%` watched while playing.
- **Steps**:
  1. Start a 10-minute video.
  2. Pause the video at 9:46 (14 seconds before end).
  3. **Expected Result**: The material remains **unwatched** (`watched: false`). Pausing near the end no longer triggers premature completion.
  4. Resume playback and let it play across the 9:30 mark (95% of 10 min) while in `PLAYING` state, or let it play until YouTube fires `ENDED`.
  5. **Expected Result**: Material is marked `"Completed"` with the green checkmark badge. Completion callback fires at most once per session.

#### 5. Mark as Unwatched Test

- **Objective**: Ensure marking as unwatched resets progress and playlist index, and verifies database updates are idempotent.
- **Steps**:
  1. On a completed material card, open the options menu (`...`) and click `"Mark as unwatched"`.
  2. **Expected Result**: Card status changes from `"Completed"` back to `"Not yet started"`. Progress seconds and playlist index reset to 0.
  3. Re-mark as completed. Verify the database update query only targets materials where `watched = false`.

#### 6. Network Loss & Retry Test

- **Objective**: Ensure `saveProgress` retries once on network failure and displays the "Progress not saved" error indicator if still failing.
- **Steps**:
  1. In Chrome DevTools, open the **Network** tab and toggle **Offline**.
  2. Let the player reach a save trigger (pause or 10s playback).
  3. Observe error handling in console and player controls.
  4. **Expected Result**: `saveProgress` logs a retry attempt after 500ms. An amber badge displays: `⚠ Progress not saved` with a clickable `Retry` button.
  5. Re-enable network in DevTools and click `Retry`.
  6. **Expected Result**: The save succeeds, the amber badge disappears, and the updated position is saved.

#### 7. Keyboard Shortcuts & Speed Selector Test

- **Objective**: Verify Space, Left Arrow, Right Arrow, and remembered playback speed.
- **Steps**:
  1. Press `Space` to toggle between Play and Pause (does not scroll page).
  2. Press `ArrowLeft` to jump back 10 seconds.
  3. Press `ArrowRight` to jump forward 10 seconds.
  4. In the player bar, click the speedometer icon (`1x`) and select `1.5x`.
  5. Reload the page or switch videos.
  6. **Expected Result**: Video plays at 1.5x speed. The selector shows `1.5x` as remembered for the signed-in user across sessions.
