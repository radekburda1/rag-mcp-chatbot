import ChatUI from "@/components/ChatUI";

export default function Home() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950 font-sans p-4 sm:p-8">
      <main className="w-full h-full max-w-4xl">
        <ChatUI />
      </main>
    </div>
  );
}
