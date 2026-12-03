import Link from 'next/link';

// Footer of the login and signup cards: a rule, then a link to the other one.
export function AuthSwitch({
  question,
  href,
  label,
}: {
  question: string;
  href: string;
  label: string;
}) {
  return (
    <p className="border-t pt-4 text-center t-small text-muted-foreground">
      {question}{' '}
      <Link
        href={href}
        className="text-primary underline decoration-primary/40 decoration-dotted underline-offset-4 hover:decoration-solid"
      >
        {label}
      </Link>
    </p>
  );
}
