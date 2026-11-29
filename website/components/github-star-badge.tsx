import { StarIcon } from "lucide-react";

/**
 * The header's GitHub link content: a star and "GitHub". No star count: it needed a request to
 * GitHub at build time, and its number was not part of the link's accessible name.
 */
export function GithubStarBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <StarIcon aria-hidden="true" className="size-3.5" />
      GitHub
    </span>
  );
}
