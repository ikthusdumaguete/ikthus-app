# Ikthus app

The church app of Ikthus Dumaguete. Its first function is **Finance requisition**: a request is sent, the governance approver decides, and Finance prepares the voucher and releases the cash.

## How it works

1. **Request.** A member signs in with an email code, chooses Operation (then Ikthus North or South, the area and the team) or Administration, and fills in one short form. It asks whether they already paid: if so it is a reimbursement and needs a photo of the receipt, taken with the camera or uploaded.
2. **Approve.** The approver gets an email and taps Approve or Decline.
3. **Prepare.** Finance sees only approved requests. The account is suggested and the fund is General Fund; both can be changed from a list. The app gives the next CV numbers and prints two vouchers on each page.
   Weekly payments set in Settings (Automatic payments) arrive here by themselves, with no request or approval. A week can be skipped, or the next one added, before the voucher is prepared.
4. **Release.** When the cash is handed over, Finance marks it released. The app fills the next blank Step 3 row of that month's financial report and tells the requester.
5. **Settle.** The requester can add receipt photos after spending a cash advance. Finance records the receipts of a cash advance.

| Part | Where it lives |
| --- | --- |
| Screens | This repository, on GitHub Pages |
| Rules | `js/core.js`, used by both the backend and the demo |
| Data | "Ikthus App Database" and "Ikthus App Receipts" in the church's Google Drive |

No church data, emails or passwords belong in this repository.

## Set up (once)

Do this while signed in to the church Google account that owns the financial reports.

1. **Turn on the website.** In this repository: Settings, Pages, Deploy from a branch, `main`, `/ (root)`, Save.
2. **Add the backend.** Open <https://script.google.com>, choose New project, and name it `Ikthus app`. Replace everything in `Code.gs` with the contents of [`backend/Code.gs`](backend/Code.gs) and save.
   If you were given a `private.gs`, add it as a second script file (+, Script, name it `private`). It holds names and amounts, so never upload it to GitHub.
3. **Run setup.** Choose `setup` beside the Run button, press Run, and allow access. This creates the database, the receipts folder and a daily run for the weekly payments.
4. **Deploy.** Deploy, New deployment, type Web app. Execute as **Me**. Who has access: **Anyone**. Copy the web app link. (People still have to sign in; "Anyone" only lets the website reach the backend.)
5. **Connect them.** Paste the link between the quotes in [`js/config.js`](js/config.js) and commit.
6. **Give roles.** Open the app, sign in with the same Google account's email, and go to Settings. Add the approver and the Finance team, fill in "Prepared by", and check the next CV number.

Until step 5, the website runs as a demo with sample data.

## Each month

The report must be a Google Sheet named like `January 2027 Financial Report`, with the usual Step 3 table. If it is missing or Step 3 is full, the release still goes through, and Finance sees a notice with a **Try again** button. The app never adds rows, because the fund boxes sit beside the table.

## Good to know

- Requests sent with the old Google Form arrive for approval by themselves. Their row is marked DISBURSED, with the CV number, when Finance releases them. People get emails from the app only after they have signed in once.
- CV numbers carry on from year to year. An admin can change the next number in Settings.
- If Finance raises an approved amount, the request goes back to the approver. Lowering it does not.
- A free Gmail account can send about 100 emails a day. Sign-in codes and notices share that limit.

## Changing the app

```
npm test         # checks the rules and the Google backend
npm run build    # rebuilds backend/Code.gs after editing js/core.js or backend/google.gs
```

After changing the backend, paste the new `Code.gs`, then use Deploy, Manage deployments, Edit, New version, so the link stays the same.

To add another church function, write a file like `js/settings.js` that calls `Ikthus.add({ nav, home, views, actions, forms })`, and load it in `index.html`.
