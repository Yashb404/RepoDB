import { Link } from '../components/Link';

// One message for unknown paths and for blueprints that never existed, expired or were deleted:
// the server deliberately does not tell those apart, so neither does the page.
export function NotFound() {
  return (
    <section className="sheet reveal mx-auto mt-10 max-w-xl px-6 py-8 text-center">
      <p className="label text-signal">404</p>
      <h2 className="mt-2 font-display text-4xl italic">Nothing on this sheet</h2>
      <p className="mt-3 text-[12.5px] leading-relaxed text-chalk-dim">
        This link doesn’t exist, has expired, or was deleted by its owner.
      </p>
      <Link to="/" className="label mt-5 inline-block border border-signal px-4 py-2 text-signal-soft hover:bg-signal/15">
        Start a new one
      </Link>
    </section>
  );
}
