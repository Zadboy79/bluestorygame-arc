export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="glass-inner px-4 py-8 text-center">
      <p className="display text-base font-semibold">{title}</p>
      <p className="mt-1 text-sm text-pretty" style={{ color: 'var(--muted)' }}>
        {body}
      </p>
    </div>
  )
}
