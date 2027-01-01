# Coversbee Data

**Live app:** [coversbee-mail.vercel.app](https://coversbee-mail.vercel.app)

The internal tool CoversBee staff use to run the store. It brings orders, customers, stock, ads, website visits and money into one place, so nobody has to piece them together from Blanxer, Meta and Google Analytics.

## What it does

| Section | What it's for |
| --- | --- |
| **Today** | What needs doing now, and how the month is going against the sales target |
| **Events & offers** | Coming holidays on the Nepali calendar, which slow stock to clear at each, and the offers made in Blanxer |
| **Orders** | Every Blanxer order, plus sales made outside Blanxer |
| **Customers** | Who bought what, who hasn't been back, and their discount codes |
| **Email log** | Which emails went out, which failed, and the switches for automatic ones |
| **Data** | Sales, costs, profit, products and delivery for any dates |
| **Ads & sales** | What Instagram boosts cost and what sold alongside them |
| **Website** | Who visits the shop, where they come from, and which cases they look at and add to cart |
| **Restock** | What to reorder, by phone model, and which stock isn't selling |
| **Expenses** | What was spent, who paid, and what is still to be paid back |
| **Statements** | The bank balance at each month end against the records, and closing a month with a report |

## How it works

```mermaid
flowchart LR
  B[Blanxer<br/>orders and stock] --> APP
  M[Meta<br/>ad results] --> APP
  G[Google Analytics<br/>website visits] --> APP
  S[Staff<br/>expenses and balances] --> APP
  APP[Coversbee Data] <--> DB[(Database)]
  APP --> P[Pages and reports]
  APP --> E[Emails to customers]
```

1. **Data comes in by itself.** Orders, stock and ad results sync on a schedule, and while someone has the app open. Website visits are read when the page is opened. Staff mainly type in expenses, bank balances and sales made outside Blanxer.
2. **Blanxer has the final say on orders.** The app copies from it, never changes it, and never deletes an order.
3. **Each rule is written once.** What counts as a sale, when a day starts (Nepal time) and what a product cost are decided in one place, so every page agrees. The info icon beside a page's title explains its figures.
4. **Emails go out one at a time** from the store's own mailbox. Staff choose which ones are automatic, and customers can unsubscribe.
5. **Only staff can sign in.** Accounts are created by hand, and there is no public signup.

It is a Next.js app on Vercel with a Supabase (Postgres) database. Merging to `master` puts a change live, and database changes are applied at the same time.

## Running it locally

Needs Node, and Docker for the local database.

```bash
npm install
npx supabase start      # prints the address and keys for .env.local
npx supabase db reset   # creates the tables
npm run dev             # http://localhost:3000
```

Copy `.env.example` to `.env.local` first. Before opening a pull request, run `npm test`, `npm run test:db`, `npm run lint` and `npm run build`.

## Finding your way around

| Path | What's there |
| --- | --- |
| `app/(staff)/` | The pages staff see |
| `app/api/` | Sync, email and scheduled routes |
| `lib/` | The logic, one folder per area, with its tests beside it |
| `supabase/` | The database, as migrations, and its tests |

More detail:
- [docs/setup.md](docs/setup.md): settings, scheduled jobs, hosting, and connecting Supabase and Zoho
- [docs/data-model.md](docs/data-model.md): every table and view
- [CLAUDE.md](CLAUDE.md): the rules to follow when changing the code
