export function Greeting() {
  return (
    <div className="mx-auto max-w-xl space-y-3 py-12 text-center">
      <h1 className="font-semibold text-2xl tracking-tight">Hi, what should we look at?</h1>
      <p className="text-muted-foreground text-sm">
        Attach an XLSX or CSV file with the paperclip below, then ask questions about it. The chat
        will use the data tools to read actual rows back rather than guessing.
      </p>
    </div>
  );
}
