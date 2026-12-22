# HostelHub: Multi-hostel management with WhatsApp

Manage several hostels from one dashboard: rooms and beds, members, monthly fees (with or without meal), fines, security deposits, payment claims, expenses, profit reports, QR self-registration and WhatsApp messages. All amounts are in PKR.

## Run it

Requires Node.js 22.13 or newer. The app uses Node's built-in SQLite, so no database server is needed.

```powershell
npm install
npm start
```

Open http://localhost:3000. Sign in with `ADMIN_USER` and `ADMIN_PASSWORD` from the `.env` file.

- To fill an empty database with demo data, run `npm run seed`.
- To start fresh, stop the server and delete the `data` folder.

## How the WhatsApp connection works

| Mode | Setup | What happens when you approve a message |
|---|---|---|
| **Manual** (default) | none | WhatsApp opens (wa.me) with the text already typed. You press Send. Free. |
| **Cloud API** | fill `WA_TOKEN` and `WA_PHONE_NUMBER_ID` in `.env` | The server sends the message through Meta's API. Bulk send and auto-send are enabled. |

Every automatic message goes into **WhatsApp → Approval queue** first: due reminders, late fines, receipts, deposit deductions, welcome messages and announcements. You check it and click Send. If you switch on **Auto-send**, these messages go out without waiting for approval.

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

- **QR Registration:** generate a link or QR code for each hostel. New members open it, fill in their details and pick a free bed. Their registration then shows under **Members → Pending** for you to approve. Approving creates the deposit, mattress and first-month charges and sends a welcome message.
- **Member portal:** each member gets a private link showing their dues and history. If they paid by JazzCash, EasyPaisa or bank transfer, they can submit a **payment claim** there. You approve it under **Fees & Dues → Payment claims**, and a receipt goes to their WhatsApp.

Links and QR codes use `PUBLIC_URL`, which you can change in Settings. By default it is this computer's Wi-Fi address, which only works for phones on the same Wi-Fi. Once you deploy online, set it to your domain.

## Project layout

```
server.js      REST API, public endpoints, WhatsApp webhook
core.js        billing jobs, message texts, outbox, member activation
whatsapp.js    Meta Cloud API client + wa.me links
db.js          SQLite schema (data/hostel.db)
seed.js        demo data
public/        admin app (index.html, app.js), register.html, member.html, styles.css
```
