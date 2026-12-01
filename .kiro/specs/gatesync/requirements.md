# Requirements Document

## Introduction

GateSync is a mobile-friendly Progressive Web App (PWA) for event entrance teams operating without internet access. It is built with React, TypeScript, and Vite, stores data in IndexedDB, and uses a service worker so the app reloads offline after initial setup. QR scanning libraries and all other required assets are bundled locally.

The first version supports one event, two independent gate devices, and 20 fictional guests with stable ticket IDs. Each device carries its own device ID and gate name. Volunteers check guests in by searching a name or scanning a ticket QR code. Devices exchange check-in records with each other by displaying and scanning QR codes split across multiple numbered frames when needed. The app shows attendance as a count of unique tickets on the current device and flags tickets checked in at more than one gate after an exchange.

## Glossary

- **App**: The GateSync Progressive Web App running in a mobile browser.
- **Device**: A single physical phone or tablet running one instance of the App, identified by a stable Device_ID and a human-readable Gate_Name.
- **Device_ID**: A unique identifier assigned to a Device at first launch and persisted in IndexedDB.
- **Gate_Name**: A human-readable label (e.g. "Gate A") assigned to a Device during setup and persisted in IndexedDB.
- **Event**: The single event record bundled into the App, containing an Event_ID, name, date, and the Guest_List.
- **Event_ID**: A stable identifier for the Event, embedded in the app bundle.
- **Guest**: A person in the Guest_List, identified by a Name and a stable Ticket_ID.
- **Ticket_ID**: A stable, unique identifier for a Guest's ticket, embedded in the app bundle and encoded in the ticket QR code.
- **Check-In_Record**: A record created when a Guest is checked in, containing a Record_ID, Ticket_ID, Device_ID, Gate_Name, Event_ID, and UTC Timestamp.
- **Record_ID**: A UUID generated at check-in time, unique across all Devices.
- **Local_Store**: The IndexedDB database for a single Device, holding the Event, Guest_List, Device configuration, and all Check-In_Records known to that Device.
- **Attendance_Count**: The number of distinct Ticket_IDs present in Check-In_Records on the current Device.
- **Exchange_Payload**: A JSON structure containing one or more Check-In_Records transmitted between Devices via QR codes.
- **QR_Frame**: A single QR code image carrying a numbered slice of an Exchange_Payload when the total payload exceeds a safe single-code capacity.
- **Duplicate_Flag**: A marker set on a Check-In_Record when another record with the same Ticket_ID but a different Gate_Name exists in the Local_Store after a merge.
- **Merge**: The operation of importing incoming Check-In_Records, skipping records whose Record_ID already exists in the Local_Store, and setting Duplicate_Flags where needed.
- **Service_Worker**: The registered service worker that caches app assets for offline loading.
- **Camera_Permission**: The browser permission required to access the device camera for QR scanning.

## Requirements

### Requirement 1: Device Setup

**User Story:** As a gate volunteer, I want my device to remember its own ID and gate name, so that every check-in record is correctly attributed without re-entering this information.

#### Acceptance Criteria

1. WHEN the App launches for the first time, THE App SHALL generate a Device_ID using a UUID v4 algorithm and persist it in the Local_Store.
2. WHEN the App launches for the first time, THE App SHALL prompt the volunteer to enter a Gate_Name between 1 and 50 characters containing at least one non-whitespace character, and persist the entered value in the Local_Store.
3. IF the volunteer submits a Gate_Name that is empty or contains only whitespace characters, THEN THE App SHALL reject the submission and display an error indicating that a valid gate name is required.
4. WHEN the App launches on a device that already has both a Device_ID and a Gate_Name stored in the Local_Store, THE App SHALL load those values without prompting the volunteer.
5. IF the App launches and the Local_Store is missing either the Device_ID or the Gate_Name, THEN THE App SHALL treat the launch as a first-time launch and execute criteria 1 and 2.
6. THE Local_Store SHALL retain the Device_ID and Gate_Name across page refreshes and browser restarts.

---

### Requirement 2: Bundled Event and Guest List

**User Story:** As an event organiser, I want the event data and guest list bundled into the app, so that gate devices have all the information they need before going offline.

#### Acceptance Criteria

1. THE App SHALL include exactly one Event record containing an Event_ID, event name, event date in YYYY-MM-DD format, and a Guest_List of exactly 20 Guest records, where the Event_ID is fixed at build time and does not change at runtime.
2. THE App SHALL include each Guest record with a Name that is unique within the Guest_List and a Ticket_ID that is unique within the Guest_List and fixed at build time.
3. WHEN the App initialises and no Event record is present in the Local_Store, THE App SHALL load the bundled Event and Guest_List into the Local_Store.
4. IF the bundled Event or Guest_List data is absent or cannot be parsed during initialisation, THEN THE App SHALL display an error message indicating that required data failed to load and prevent further operation.
5. WHILE the device has no network connection, THE App SHALL serve the Event record and all 20 Guest records from the Local_Store, returning the same data as was written during initialisation, across app restarts.

---

### Requirement 3: Offline Loading via Service Worker

**User Story:** As a gate volunteer, I want the app to load without internet after the first visit, so that connectivity issues at the venue do not prevent check-ins.

#### Acceptance Criteria

1. WHEN the Service_Worker installs for the first time, THE Service_Worker SHALL cache all app assets, including JavaScript bundles, CSS, HTML, and QR library files, before the install event completes.
2. IF the Service_Worker fails to cache one or more required assets during install, THEN THE Service_Worker SHALL abort the installation and display an error message indicating which assets failed to cache.
3. WHEN the App is loaded without a network connection after the initial setup, THE Service_Worker SHALL serve all cached assets so the App loads fully within 3 seconds.
4. WHEN a new version of the App is deployed, THE Service_Worker SHALL activate the new cache and remove all previous cache versions on the next load, ensuring no more than 2 cache versions exist simultaneously.
5. IF the cached assets required to load the App are missing or corrupted when the App is loaded without a network connection, THEN THE Service_Worker SHALL display an error message indicating that the App must be loaded at least once with an active network connection.

---

### Requirement 4: Guest Search

**User Story:** As a gate volunteer, I want to search for a guest by name, so that I can find and check in a guest quickly when they present themselves without a scannable code.

#### Acceptance Criteria

1. THE App SHALL display a text search field on the check-in screen.
2. WHEN the volunteer types at least one character into the search field, THE App SHALL display all Guests whose Name contains the entered string using a case-insensitive match, up to a maximum of 50 results.
3. WHEN no Guests match the search string, THE App SHALL display a message indicating that no matching guest was found.
4. WHEN the volunteer selects a Guest from the search results, THE App SHALL display that Guest's check-in status before confirming check-in.
5. IF the guest list data is unavailable when the volunteer submits a search query, THEN THE App SHALL display an error message indicating the search could not be completed and preserve the current search field text.

---

### Requirement 5: QR Code Ticket Scanning

**User Story:** As a gate volunteer, I want to scan a guest's ticket QR code with the device camera, so that I can check them in quickly at the gate.

#### Acceptance Criteria

1. THE App SHALL provide a QR scan interface that activates the device camera to read a Ticket_ID from a QR code.
2. WHEN the camera successfully decodes a QR code containing a Ticket_ID that exists in the event and has not yet been used, THE App SHALL identify the corresponding Guest and proceed to check-in confirmation.
3. WHEN the camera decodes a QR code whose content does not match the Ticket_ID format, THE App SHALL display an error message indicating the QR code is not a valid event ticket.
4. WHEN the camera decodes a QR code containing a Ticket_ID that matches the Ticket_ID format but is not found in the event, THE App SHALL display an error message indicating the ticket is not recognised for this event.
5. WHEN the camera decodes a QR code containing a Ticket_ID that has already been used for check-in, THE App SHALL display an error message indicating the ticket has already been checked in, and SHALL NOT proceed to check-in confirmation.
6. IF Camera_Permission is denied by the volunteer or the browser, THEN THE App SHALL display an explanation stating that camera access is required for scanning and offer a manual Ticket_ID entry field as a fallback.
7. IF the device has no camera or the camera fails to initialise, THEN THE App SHALL automatically display the manual Ticket_ID entry field without requiring the volunteer to take any action.
8. WHEN the volunteer submits a Ticket_ID via the manual entry field, THE App SHALL accept only values between 1 and 64 alphanumeric characters in length and treat a valid submission identically to a successful QR scan result.

---

### Requirement 6: Check-In Confirmation and Record Creation

**User Story:** As a gate volunteer, I want to confirm a check-in and have it saved immediately, so that the guest's attendance is recorded even if the device loses power immediately afterward.

#### Acceptance Criteria

1. WHEN a Guest is identified by search or scan, THE App SHALL display the Guest's Name and Ticket_ID and prompt the volunteer to confirm or cancel the check-in.
2. WHEN the volunteer confirms check-in, THE App SHALL create a Check-In_Record containing a newly generated Record_ID, the Ticket_ID, the Device_ID, the Gate_Name, the Event_ID, and the current UTC Timestamp.
3. WHEN the volunteer confirms check-in, THE App SHALL persist the Check-In_Record to the Local_Store before displaying any confirmation to the volunteer.
4. WHEN a Ticket_ID that already has a Check-In_Record in the Local_Store or in any synced records is confirmed for check-in, THE App SHALL display a warning indicating the ticket has already been checked in, including the Gate_Name and UTC Timestamp of the original check-in.
5. WHEN a Check-In_Record is successfully saved to the Local_Store, THE App SHALL display a success confirmation showing the Guest's Name and Ticket_ID.
6. IF the Local_Store write fails, THEN THE App SHALL display an error message indicating the check-in was not recorded and SHALL NOT advance to the success confirmation screen.
7. WHEN the volunteer cancels the check-in prompt, THE App SHALL discard any partially created Check-In_Record and return to the identification screen without creating a record.

---

### Requirement 7: Attendance Count

**User Story:** As a gate supervisor, I want to see the current attendance count at any time, so that I know how many guests have entered through the gates I can see.

#### Acceptance Criteria

1. THE App SHALL display the Attendance_Count on the check-in screen.
2. THE App SHALL compute the Attendance_Count as the number of distinct Ticket_IDs present across all Check-In_Records in the Local_Store.
3. WHEN a new Check-In_Record is saved, THE App SHALL update the displayed Attendance_Count within 1 second without requiring a page refresh.
4. THE App SHALL display a notice on the check-in screen explaining that the Attendance_Count reflects Check-In_Records stored on this device only and may not include check-ins performed on other gate devices.
5. IF the Local_Store contains no Check-In_Records, THEN THE App SHALL display an Attendance_Count of 0.

---

### Requirement 8: QR-Based Record Exchange — Export

**User Story:** As a gate volunteer, I want to display my check-in records as QR codes, so that another device can scan and import them without an internet connection.

#### Acceptance Criteria

1. THE App SHALL provide an export interface that encodes all Check-In_Records in the Local_Store, regardless of sync status, into an Exchange_Payload.
2. THE Exchange_Payload SHALL be a JSON structure containing the Event_ID, a total frame count, the current frame index, and the slice of Check-In_Records for that frame.
3. IF the Exchange_Payload encoded as a single QR code exceeds 2 953 bytes, THEN THE App SHALL split the payload across multiple QR_Frames, each no larger than 2 953 bytes, using QR error correction level L.
4. WHEN multiple QR_Frames are needed, THE App SHALL display each frame with its frame number and total count and provide controls to advance to the next frame or return to the previous one.
5. IF the user activates the advance control while on the last frame, THEN THE App SHALL wrap to the first frame.
6. IF the user activates the previous control while on the first frame, THEN THE App SHALL wrap to the last frame.
7. THE App SHALL render each QR_Frame at a minimum of 250 × 250 CSS pixels.

---

### Requirement 9: QR-Based Record Exchange — Import

**User Story:** As a gate volunteer, I want to scan QR codes from another device, so that I can merge that device's check-in records into mine.

#### Acceptance Criteria

1. THE App SHALL provide an import interface that uses the device camera to scan one or more QR_Frames from another device.
2. WHEN all QR_Frames indicated by the total frame count encoded in each QR_Frame have been scanned, THE App SHALL decode the Exchange_Payload and pass it to the Merge operation.
3. WHEN a scanned QR_Frame contains an Event_ID that does not match the local Event_ID, THE App SHALL reject the frame, display an error message indicating the Event_ID mismatch, discard all frames collected so far, and reset the session to the ready-to-scan state.
4. WHEN a scanned QR_Frame contains malformed JSON or is missing any required field, THE App SHALL reject the frame and display an error message indicating which field or condition failed validation.
5. WHEN the volunteer scans a frame that has already been scanned in the current session, THE App SHALL deduplicate it silently and continue waiting for the remaining frames.
6. WHILE a scan session is in progress, THE App SHALL display the count of unique frames collected and the total frame count expected, updating the display after each successfully accepted frame.

---

### Requirement 10: Merge Logic

**User Story:** As a gate volunteer, I want imported records to merge safely into my local store, so that repeated exchanges do not create duplicate records or corrupt the attendance count.

#### Acceptance Criteria

1. WHEN the Merge operation runs, THE App SHALL insert each incoming Check-In_Record whose Record_ID does not already exist in the Local_Store.
2. WHEN the Merge operation runs, THE App SHALL skip any incoming Check-In_Record whose Record_ID already exists in the Local_Store, regardless of whether its other fields differ from the stored record.
3. WHEN the Merge operation completes, THE App SHALL update the Attendance_Count to equal the total number of distinct Record_IDs present in the Local_Store.
4. THE App SHALL ensure that for any set of Check-In_Records merged one or more times in any order, the Local_Store contains the same set of records as it would after a single Merge of that set.
5. WHEN the Merge operation completes, THE App SHALL display a merge summary indicating the count of records inserted and the count of records skipped.
6. IF the imported data set contains zero Check-In_Records, THEN THE App SHALL complete the Merge operation without modifying the Local_Store and SHALL display a merge summary showing zero records inserted and zero records skipped.

---

### Requirement 11: Duplicate Flag and Review

**User Story:** As an event supervisor, I want to see tickets that were checked in at more than one gate, so that I can investigate potential issues after an exchange.

#### Acceptance Criteria

1. WHEN the Merge operation inserts a Check-In_Record whose Ticket_ID already exists in the Local_Store under a different Gate_Name, THE App SHALL set a Duplicate_Flag on both the existing record and the incoming record before the merge transaction completes.
2. THE App SHALL provide a duplicate review screen listing all records that carry a Duplicate_Flag, grouped by Ticket_ID, where each group displays the Ticket_ID, Gate_Name, and Check-In timestamp of every record in that group.
3. WHEN the duplicate review screen is opened and no records carry a Duplicate_Flag, THE App SHALL display a message indicating that no conflicts have been found.
4. THE App SHALL preserve all Duplicate_Flagged records and SHALL NOT automatically remove any of them.
5. IF the Merge operation fails to set a Duplicate_Flag on either the existing or incoming record, THEN THE App SHALL abort the merge transaction for that Check-In_Record and retain both records in their pre-merge state.

---

### Requirement 12: File Export and Import Fallback

**User Story:** As a gate volunteer, I want to export and import check-in records as a file, so that I can exchange records when QR scanning between devices is impractical.

#### Acceptance Criteria

1. THE App SHALL provide a file export function that serialises all Check-In_Records in the Local_Store to a JSON file and triggers a browser download, where the filename includes the Event_ID and the UTC timestamp of export.
2. THE App SHALL provide a file import function that accepts a JSON file of up to 10 MB from the volunteer and passes its contents to the Merge operation.
3. WHEN the imported file contains an Event_ID that does not match the local Event_ID, THE App SHALL reject the file without modifying the Local_Store and display an error message indicating the Event_ID mismatch.
4. WHEN the imported file is malformed or missing required fields, THE App SHALL reject the file without modifying the Local_Store and display a validation error indicating which field is absent or invalid.
5. WHEN the volunteer initiates an import and the Merge operation completes successfully, THE App SHALL display a summary indicating the count of records added and the count of duplicate records skipped.

---

### Requirement 13: Verification and Test Reporting

**User Story:** As a developer, I want automated and manual checks to verify the app's key behaviours, so that regressions are caught early and device-specific scenarios are documented for testers.

#### Acceptance Criteria

1. THE App SHALL include automated tests that verify that Check-In_Records persisted to the Local_Store survive a simulated page refresh, where the simulation clears all in-memory state and re-initialises the App from the Local_Store without reloading the browser process.
2. THE App SHALL include automated tests that verify that running the Merge operation at least 3 consecutive times with the same records produces the same Attendance_Count and record set on each run (idempotence property).
3. THE App SHALL include automated tests that verify that importing records carrying an Event_ID that does not match the current session's Event_ID is rejected, such that the Local_Store record count remains unchanged and the App displays an error message indicating an Event_ID mismatch.
4. THE App SHALL include automated tests that verify that two records for the same Ticket_ID from different Gate_Names both remain in the Local_Store after a Merge and both carry a Duplicate_Flag.
5. THE App SHALL produce a test report as a human-readable file that lists each automated check by name with its pass or fail result, and that is generated or updated each time the automated test suite is executed.
6. THE App SHALL include a written section in the test report that lists each check requiring two physical devices, states that it cannot be run automatically, and provides numbered step-by-step instructions sufficient for a tester with no prior knowledge of the App to execute and record a pass or fail result.
7. WHEN the built App is served from a local file server without a network connection, THE Service_Worker SHALL serve all pages and assets so that the App loads and the Check-In scanning, Attendance_Count display, and Merge operations are all accessible and functional without any network request succeeding (this check is listed in the manual section of the test report).
