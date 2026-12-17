# System design

## Architecture

```mermaid
flowchart TD
  User --> Router[React hash router]
  Router --> UI[Dashboard, forms and investigations]
  UI --> Services[Simulator, validation, rules and reports]
  Services --> Repo[Dexie workspace transaction]
  Repo --> DB[(IndexedDB v1)]
  DB --> UI
  UI --> Files[CSV, JSON and browser print]
```

## Data flow

```mermaid
flowchart LR
  CSV --> Preview --> Validation
  Validation -->|errors| Reject[Row error CSV]
  Validation -->|accepted| Readings
  Scenario --> Readings
  Inventory --> Occupancy
  Rules --> Evaluation
  Occupancy --> Evaluation
  Readings --> Evaluation
  Evaluation --> History[Readings and incidents]
  History --> Review --> Audit
  History --> Charts
  Audit --> Reports
  History --> Reports
```

## Logical ER diagram

```mermaid
erDiagram
  MEDICINE ||--o{ BATCH : identifies
  BATCH ||--o{ STAY : occupies
  LOCATION ||--o{ STAY : hosts
  LOCATION ||--o{ READING : records
  SESSION o|--o{ READING : simulates
  IMPORT o|--o{ READING : supplies
  READING }o--o{ ALERT : explains
  ALERT }o--o{ BATCH : affects
  SETTINGS ||--o{ ALERT : prioritizes
  WORKSPACE ||--o{ AUDIT : logs
  MEDICINE { string id PK
    string reference
    string unit
    string min
    string max }
  STAY { string batch FK
    string location FK
    string start
    string end }
  ALERT { string id PK
    string incident
    string rule
    string status
    string history }
```

Storage rules are embedded in medicines and locations. Simulation scenario parameters live in Sessions. Review history is appended to each alert. Seed readings use DEMO as a stream identifier. Reading-to-incident links use location, stream and time. Referential checks are enforced in application code.

## Risk analysis

```mermaid
flowchart TD
  R[Reading] --> Q{Valid and continuous?}
  Q -->|Gap| G[Record uncertainty and interrupt estimates]
  G --> V{Valid sample?}
  Q -->|Yes| M[Match stays at sample time]
  V -->|Yes| M
  V -->|No| U[Missing data incident]
  M --> T{Outside a configured limit?}
  T -->|Yes| E[Open or extend excursion]
  T -->|No| N[End observed excursion, keep review open]
  E --> P[Evaluate peak, elapsed time and repeats]
  U --> P
  P --> A[Prioritize alert]
  A --> I[Human investigation and notes]
  N --> I
```

Bounds are inclusive. Temperature is converted to each rule's unit before comparison. Humidity and light are checked only when supplied as requirements. Occupancy includes the start and excludes the end. Each stream uses its own timeline. A gap greater than 1.5 times the expected interval marks uncertainty. Duration in minutes spans the first to last observed violation, excluding the next normal sample. A single violating reading has zero measured span. An unknown end does not prove continued exposure.

The configured baseline severity increases to High for missing samples or a repeat count reaching the configured limit, and Critical for reaching the duration or peak deviation threshold. The deviation threshold is a demonstration number in each rule's own units, without clinical calibration. A repeat matches the same rule, entity, affected batch set, direction and stream. Acknowledgement never releases a batch. Expiry reminders use UTC calendar days. Stale checks run on refresh and approximately once per minute while open.

Optional temperature anomalies use the previous 6–12 valid values in the stream. A departure over three population standard deviations, with a 0.2 °C minimum standard deviation, is flagged separately. No model infers degradation or authorizes use.

