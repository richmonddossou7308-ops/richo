export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-16">
      <div className="glass h-10 w-48 animate-pulse rounded-full" />
      <div className="glass h-32 animate-pulse rounded-[24px]" />
    </div>
  );
}
