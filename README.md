# HostelHub: Multi-hostel management with WhatsApp

Manage several hostels from one dashboard: rooms and beds, members, monthly fees (with or without meal), fines, security deposits, payment claims, expenses, staff salaries, profit reports, QR self-registration and WhatsApp messages. All amounts are in PKR.

The server is Express with Node's built-in SQLite. The admin app, public registration form and member portal are a React app in `client/`, which the server serves from `client/dist`.

## Run it

Requires Node.js 22.13 or newer. No database server is needed.

```bash
npm install
cp .env.example .env   # then set ADMIN_USER and ADMIN_PASSWORD
npm run build          # installs the client and builds client/dist
npm start
```

Open http://localhost:3000 and sign in with `ADMIN_USER` and `ADMIN_PASSWORD`.

- Run `npm run build` again after changing anything in `client/`.
- To fill an empty database with demo data, run `npm run seed`. It refuses to touch a database that already has data.
- To start fresh, stop the server and delete the `data` folder.
- While working on the UI, keep `npm start` running and run `npm run dev:ui` for a live-reloading copy on http://localhost:5173.

Upgrading an existing install needs no manual steps: new tables and columns are added when the server starts, and existing members get a member ID.

## What is in the app

| Page | What you do there |
|---|---|
| Dashboard | Money collected, dues, expenses, profit, occupancy, approvals, and how many members are fully paid |
| Hostels, Rooms & beds | Set up hostels, due days, late fines, rooms and rent per bed |
| Members | Add and approve members, search by name, member ID, phone, CNIC or room, open a member's ledger |
| Fees & dues | See who owes what, record payments, **Mark paid**, send reminders, approve payment claims |
| Security deposits | Deposits held per member, receive what is still due, deduct from a deposit |
| Fines | All fines, apply a new one, remove one |
| Expenses | Record expenses by category |
| Staff & salaries | Staff per hostel, monthly salary, what is unpaid this month, salary history |
| WhatsApp | Approval queue, announcements, message history |
| QR registration | Registration link and QR code per hostel |
| Reports | Profit and member reports, printing and CSV export |
| Settings | Theme, backup and restore, WhatsApp, public link, billing |

The hostel selector in the top bar filters every list.

### Member IDs

Each member has a member ID such as `STU-48213`. Leave the field empty to have one generated, or type your own (up to 20 characters, unique).

### Mark paid

**Mark paid** records the member's whole outstanding balance, which can include older months, as a cash payment dated today and queues the usual receipt. Use **Pay** for part payments or other payment methods.

### Fines and security deposits

- A fine you apply (from **Fines** or a member's page) is taken from the deposit first: the smaller of the fine and the deposit held. The rest stays on the member's balance. The WhatsApp fine message says how much was deducted.
- Removing such a fine puts the money back into the deposit of an active member.
- Automatic late fees from the billing job do not touch the deposit.
- A deposit counts as held from the day a member is approved. On the deposits page, payments count towards the deposit first, so **Receive** is offered while the deposit has not been paid, or after deductions have used part of it.

### Staff salaries

Recording a salary also adds an expense under **Staff salaries** (you can switch this off per payment), so profit reports include it. Deleting the salary payment deletes that expense. Do not also enter the same salary by hand on the Expenses page.

### Light and dark theme

Use the sun/moon button in the top bar or **Settings → Appearance**. The choice is saved in the browser and also applies to the login, registration and member portal pages.

### Backup and restore

**Settings → Backup & restore** downloads all data as one JSON file named with the date, and restores such a file. Restoring replaces every record on the server after you confirm; you stay signed in. The file contains members' personal details and their private portal links, so store it safely.

## How the WhatsApp connection works

| Mode | Setup | What happens when you approve a message |
|---|---|---|
| **Manual** (default) | none | WhatsApp opens (wa.me) with the text already typed. You press Send. Free. |
| **Cloud API** | fill `WA_TOKEN` and `WA_PHONE_NUMBER_ID` in `.env` | The server sends the message through Meta's API. Bulk send and auto-send are enabled. |

Every automatic message goes into **WhatsApp → Approval queue** first: due reminders, fines, receipts, deposit deductions, welcome messages and announcements. You check it and click Send. If you switch on **Auto-send**, these messages go out without waiting for approval.

### Connecting the Meta Cloud API

1. Go to developers.facebook.com, create an app and add the **WhatsApp** product.
2. Under API Setup, copy the **Phone number ID** into `WA_PHONE_NUMBER_ID`. Create a permanent token (Business Settings → System users) and put it in `WA_TOKEN`.
3. (Recommended) In WhatsApp Manager, create a **Utility** template whose body is just `{{1}}`. Put its name in `WA_TEMPLATE_NAME`. Template messages can reach members outside WhatsApp's 24-hour reply window; plain text messages can't.
4. (Optional, for replies and delivery ticks) Set `WA_VERIFY_TOKEN` to any secret. In Meta's webhook settings, enter `https://<your-domain>/webhook` with the same token and subscribe to `messages`. When a member texts "balance", they get an automatic reply with their dues.
5. Restart the server.

## Automatic billing

The server runs a billing job every hour, and you can also click **Generate dues**:

- **On the 1st of each month:** every active member is charged their monthly fee, and a due reminder is queued.
- **After each hostel's due day:** the hostel's late fine is added once per month to anyone still unpaid, and a fine message is queued.

Fee rule: monthly fee = the room's rent per bed − the hostel's *without-meal deduction* (default 5,000) for members without meal. You can override it for each member.

## QR registration and member portal

- **QR registration:** generate a link or QR code for each hostel. New members open it, fill in their details and pick a free bed. Their registration then shows under **Members → Pending** for you to approve. Approving creates the deposit, mattress and first-month charges and sends a welcome message.
- **Member portal:** each member gets a private link showing their dues and history. If they paid by JazzCash, EasyPaisa or bank transfer, they can submit a **payment claim** there. You approve it under **Fees & dues → Payment claims**, and a receipt goes to their WhatsApp.

Links and QR codes use `PUBLIC_URL`, which you can change in Settings. By default it is this computer's Wi-Fi address, which only works for phones on the same Wi-Fi. Once you deploy online, set it to your domain.

## Project layout

```
server.js      REST API, public endpoints, WhatsApp webhook
core.js        billing jobs, message texts, outbox, member activation, salaries
backup.js      JSON backup and restore
whatsapp.js    Meta Cloud API client + wa.me links
db.js          SQLite schema and upgrades (data/hostel.db)
seed.js        demo data
client/src/    React app (pages/, components/, lib/)
client/dist/   built app served by the server
public/        earlier plain-HTML UI, no longer served
```
