# Manual test guide

Use disposable accounts and data on local Supabase or staging. For local email, use the Mailpit URL from `supabase status`. Record the step, expected result, actual message, and timestamp for a failure. Share screenshots with personal data, session tokens and invitation codes removed.

## A. Accounts, screens and everyday workflows

1. **Account and profile.** Start the [local stack](RUNNING_THE_PROJECT.md), open `http://localhost:5173`, choose **Create an account**, enter a display name and unique test email, and confirm the password. Open the confirmation link in Mailpit and sign in. Verify the name displayed in the signed-in header and the signed-in account in the Business desk. Sign out, reload, then sign in with an incorrect and the correct password. Expect bad credentials to stay on the sign-in screen and correct credentials to open the workspace. The profile name comes from signup. This checkout has no general profile editor to test.
2. **Recovery.** Sign out and open **Forgot password?**. Request recovery for the test email, copy the code from Mailpit, and enter matching new passwords. Try an incorrect code first. Expect an error on the incorrect code, then a return to sign-in after success. Check the old password fails and the new one works.
3. **Inventory.** Open **Inventory → Add product**. Enter Tea, unit pack, opening stock 12, low-stock threshold 5, price Rs 150 and code TEST-TEA. Save, find the item by code, choose **Adjust stock** and remove 8 packs. Expect four on hand and a low-stock match. Edit the price and reload. An adjustment below zero or loss of a saved change is a failure.
4. **Savings ledger.** As the owner, open **Savings ledger → Create scheme**. Enter a name, contribution amount, start date and member capacity following the form, then generate a single-use invitation in the scheme. In a second browser profile, confirm another account and join using that code. Back in the owner session, record the round's contributions and the payout once eligible. In the member session, open **My Ledger** and confirm amounts, dues and history agree. Verify an already used code fails and that the member cannot perform owner actions. Ledger entries record payments made outside the app.
5. **Business forms.** Register a business from the Business desk, add a dispatch location, and refresh. Expect the business and location to persist. Test blank fields and cancelling open forms. With the [canonical product seed](LOCAL_SETUP.md#3-start-the-database-and-apply-migrations), create a branch catalog draft for `TEA100` under **Manage location drafts**. Save valid carton terms and try available-stock and manual quote inputs in the draft. Record a receipt under **View branch inventory** and check the balance and movement history. If a form asks for seller approval, use the disposable reviewer procedure in the [marketplace report](qa/marketplace-backend-test-report.md). A duplicate record or change in the wrong branch is a failure.

## B. Supplier evidence and retrieval

1. **Index and verify.** As a business owner, open **Business desk → Open supplier research → Import or update a supplier sheet**. Select `examples/supplier-research/supplier-a.csv` and click **Index supplier sheet**. Repeat for `supplier-b.csv`. Expect two names, each at Revision 1 with one offer. Supported PDFs contain selectable text with an `OFFER|` line per offer in the [documented format](qa/supplier-research.md). Arbitrary layouts and scans require preprocessing.
2. **Inspect segmentation.** Each offer row or PDF record is the unit of indexing. From the root on disposable local Supabase, run the read-only check below. Expect one row for each sample sheet with `dimensions=384`. No row, wrong dimension or a failed import indicates a parsing, model or database problem.

   ```powershell
   docker exec supabase_db_saudamart psql -U postgres -c "select s.name, o.product_code, extensions.vector_dims(o.embedding) as dimensions from marketplace.supplier_sheets s join marketplace.supplier_offers o on o.sheet_id=s.id where s.name in ('supplier-a.csv','supplier-b.csv');"
   ```

3. **Grounded comparison.** Under **Compare supplier offers**, enter `Black tea 100 g`, 100 packs, budget 30000 and leave the code blank. Click **Run supplier research**, select `TEA100` from the suggested codes, and run again. Under **Recent research**, expect Example Supplier A at Rs 25,920 and Example Supplier B at Rs 26,000. Check each sheet name, row reference and revision against the CSV. A definitive quote based solely on a semantic suggestion, unsupported price or missing evidence is a failure.
4. **Unrelated query and bad input.** Search for `unrelated industrial equipment` with no code. Expect clarification or no relevant evidence, and no supported order draft. Open a throwaway empty file named `broken.pdf` in the importer, then try a CSV with a broken header. Expect rejection and unchanged sheet inventory. An unsupported extension may be filtered by the picker; if your picker permits selecting one, expect rejection. The sheet limit is 512 KiB, 100 offers and 12 PDF pages.
5. **Replace and remove.** Re-import the exact same filename and expect one sheet with Revision 2. Remove it with **Confirm removal**, then run another comparison and check that current results omit its offers. An old draft can display its saved snapshot, but its approval must fail if that source changed or was deleted. Re-upload the deleted file and check that its offers return.

## C. Agent tools and error handling

1. **Bounded tasks.** Run the blank-code and exact-code tests in B. In the result trace, expect retrieval followed by clarification for the blank code, and `retrieve_offers → compare_offers → prepare_draft` for the qualifying exact-code comparison. Try a valid budget of 1 PKR and expect `report_no_fit` after comparison. Zero packs or a malformed budget should be rejected. A draft below the minimum feasible budget is a failure.
2. **Human approval.** In a fresh draft, click **Approve draft for follow-up** as owner or approver. Expect Approved and a confirmation that no order was placed. Check the purchaser role can run research but has no approval action. No supplier is contacted and no inventory is reserved.
3. **Provider failure.** On a disposable local stack only, put an invalid Groq key in `backend/.env` and restart FastAPI. Run a valid exact-code request once. Expect a controlled provider error, no new draft and an attempted run counted against usage. Restore the key and restart. A secret in the response or a drafted quote despite the error is a failure.

## D. Workspaces, roles and quotas

1. **Isolation.** Register a second business with a different account and use separate browser profiles. Index sheets only in the first business. Switch between businesses with a user who owns both, then check an unrelated account. The first business's sheets, drafts, branch balances and quota counters must never appear in the second.
2. **Role boundaries.** As an owner, open **Manage team access**, generate an invitation for a verified test email, then join the business in that email's session. Repeat with purchaser, approver, catalog manager and stock clerk as needed. Purchasers can research, approvers can approve, and only owners can import or delete research sheets. Use **Grant branch access** to give staff one branch. Verify that catalog or stock access stays within the granted branch and disappears after removal. Check an uninvited account cannot join with someone else's code. If a hidden action needs server-side verification, use the repository's role and tenant tests via `npm.cmd run test:db`.
3. **Plan limits.** In an empty Free workspace, expect 20 runs, 12 import attempts per UTC month and five active sheets. Use renamed copies of sample sheets to reach five, then try a sixth. Pro allows 200 runs, 80 import attempts and 20 active sheets. Verify counters update after a run and that an excess request reports a limit. Repeated Groq calls consume quota and provider usage. The database tests cover quota exhaustion without burning live Groq calls.
4. **Operator view, optional.** On disposable Supabase, confirm the test operator account, obtain its UUID from Studio → Authentication → Users, and use the SQL editor. Reopen the Business desk as that operator and check **Research plan administration** can find a workspace and apply a time-limited grant. An ordinary owner should only see their own subscription controls.

   ```sql
   insert into marketplace.platform_roles (user_id, role)
   values ('REPLACE_WITH_TEST_OPERATOR_UUID'::uuid, 'ops')
   on conflict do nothing;
   ```

## E. Promotional Pro and expiry

1. **Redeem.** Use a fresh verified owner and a workspace that has never used the launch campaign. Open **Supplier research → Manage subscription**. Enter an invalid code first and expect rejection with Free retained. Then enter `Suleiman` and use **Redeem promotional code**. Expect immediate 30-day Pro, a history entry, no payment request and the **Rank by** selector when sheets are indexed. Select **Lowest delivered cost per pack** and run the same tea comparison. Expect Supplier B to rank first (110 delivered packs for Rs 26,000, versus 108 packs for Rs 25,920).
2. **Cancel.** Click **End Pro at expiry**. Expect the current expiry to remain and the panel to record the decision. These grants already end without an automatic charge. Loss of access immediately or a payment prompt is a failure.
3. **Force expiry in a disposable database.** Find the test workspace UUID with the first query, replace the placeholder, and only run the update against that disposable workspace. Expect `UPDATE 1`. Refresh or reopen Supplier research and check expiry history/status, Free quota limits, vanished Pro ranking and retained usage. More than five stored sheets should remain visible, with only the five most recent searchable. A second redemption by that workspace or owner should be rejected if the launch campaign remains unchanged. The automated database and Python tests verify the server rejects the Pro objective on Free.

   ```sql
   select id, public_name from marketplace.businesses where public_name = 'YOUR_TEST_BUSINESS_NAME';
   update marketplace.research_subscriptions
   set starts_at = now() - interval '31 days',
       pro_until = now() - interval '1 day'
   where business_id = 'REPLACE_WITH_DISPOSABLE_WORKSPACE_UUID'::uuid;
   ```

   This simulates a clock boundary by editing test data. It does not create a new audit event. Use a fresh workspace for a clean repeat and a distinct owner for a new campaign redemption.
