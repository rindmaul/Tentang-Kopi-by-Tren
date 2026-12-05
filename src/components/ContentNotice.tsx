export function ContentNotice({ children }: { children: React.ReactNode }) {
  return (
    <p className="content-notice" role="status">
      {children}
    </p>
  );
}
