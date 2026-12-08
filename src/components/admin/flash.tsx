export function Flash({
  params,
}: {
  params: Record<string, string | string[] | undefined>;
}) {
  const ok = typeof params.ok === "string" ? params.ok : "";
  const error = typeof params.error === "string" ? params.error : "";
  if (error)
    return (
      <p className="admin-flash is-error" role="alert">
        {error}
      </p>
    );
  if (ok)
    return (
      <p className="admin-flash" role="status">
        {ok}
      </p>
    );
  return null;
}
