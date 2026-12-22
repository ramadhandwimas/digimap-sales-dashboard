import TomJerryLabels from "@/components/tom-jerry-labels";

export const metadata = { title: "Tom & Jerry | Digimap PIM 2" };

export default function TomJerryPage() {
  return <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:py-10">
    <a className="inline-flex min-h-11 items-center text-sm font-bold underline" href="/">‹ Dashboard</a>
    <h1 className="text-3xl font-black">Tom &amp; Jerry</h1>
    <TomJerryLabels/>
  </main>;
}
