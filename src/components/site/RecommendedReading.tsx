import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useCms } from "../../context/CmsContext";
import type { BlogPost } from "../../data/cmsData";
import { blogCategory, postTitle, sortByPublishDate, type BlogCategory } from "../../content/blog";
import { logAnalyticsEvent } from "../../lib/loadFirebase";
import { Container, H2, Lead } from "./Layout";
import { Reveal } from "./Reveal";

export interface ReadingList {
  title: string;
  intro: string;
  /** Hand-picked post slugs, in order. */
  slugs: string[];
  /** Fills any gap (a pick that's missing or unpublished) with the newest post in this category. */
  fallbackCategory: BlogCategory;
}

/** Picks the listed posts, then tops up from the fallback category, up to `count`. */
export const pickReading = (posts: BlogPost[], list: ReadingList, count = 3): BlogPost[] => {
  const bySlug = new Map(posts.map((p) => [p.slug, p]));
  const chosen = list.slugs.map((s) => bySlug.get(s)).filter((p): p is BlogPost => !!p);
  if (chosen.length >= count) return chosen.slice(0, count);
  const taken = new Set(chosen.map((p) => p.slug));
  const extra = sortByPublishDate(posts).filter((p) => !taken.has(p.slug) && blogCategory(p) === list.fallbackCategory);
  return [...chosen, ...extra].slice(0, count);
};

/**
 * "Recommended reading": three hand-picked blog posts as plain links, so
 * visitors (and search engines) can reach them from high-traffic pages.
 * The posts come from the CMS, so edited titles and excerpts show here too.
 */
export const RecommendedReading: React.FC<{ list: ReadingList; placement: string; className?: string }> = ({
  list,
  placement,
  className = "mt-16 sm:mt-20",
}) => {
  const { blogPosts, blogPostsReady } = useCms();
  // Until the live posts arrive, show only the hand-picked ones we already have (no fallback swap later).
  const picks = pickReading(blogPosts, list).filter((p) => blogPostsReady || list.slugs.includes(p.slug));
  if (picks.length === 0) return null;
  const id = `reading-${placement}`;
  return (
    <section aria-labelledby={id} className={className}>
      <Container>
        <H2 id={id}>{list.title}</H2>
        <Lead className="mb-6">{list.intro}</Lead>
        <ul className="grid gap-4 md:grid-cols-3">
          {picks.map((p, i) => (
            <Reveal as="li" key={p.slug} delay={i * 0.06} className="h-full">
              <article className="flex h-full flex-col rounded-card bg-white p-6">
                <p className="font-mono text-xs text-site-cyanotype">{blogCategory(p)}</p>
                <h3 className="mt-1 text-[20px] font-semibold leading-snug text-site-ink">
                  <Link
                    to={`/blog/${p.slug}`}
                    onClick={() => logAnalyticsEvent("select_content", { content_type: "recommended_reading", item_id: p.slug, placement })}
                    className="rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-site-cyanotype"
                  >
                    {postTitle(p)}
                  </Link>
                </h3>
                <p className="mt-2 line-clamp-3 text-base leading-normal text-site-slate">{p.excerpt}</p>
                <p className="mt-auto flex items-center gap-1.5 pt-5 text-[15px] text-site-slate">
                  {p.readTime}
                  <ArrowRight className="h-4 w-4 text-site-cyanotype" aria-hidden="true" />
                </p>
              </article>
            </Reveal>
          ))}
        </ul>
      </Container>
    </section>
  );
};
