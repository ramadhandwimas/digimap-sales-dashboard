import TransactionQueue from "@/components/transaction-queue";
// Review-only page for the draft PR; remove this route and proxy exemption
// before promoting a reviewed change to production. No live API is called.
export default function Page(){return <TransactionQueue demo/>}
