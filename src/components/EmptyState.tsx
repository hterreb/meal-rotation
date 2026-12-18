export function EmptyState({ message }: { message: string }) {
  return (
    <div className="empty">
      <p>{message}</p>
    </div>
  )
}
