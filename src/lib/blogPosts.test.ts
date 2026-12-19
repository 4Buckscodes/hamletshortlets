import { describe, expect, it } from 'vitest';
import { BLOG_POSTS, getBlogPost } from './blogPosts';
import { LAGOS_AREA_GUIDES } from './lagosAreaGuides';

describe('blog posts', () => {
  it('has unique URL-safe slugs and valid ISO dates', () => {
    const slugs = BLOG_POSTS.map(post => post.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const post of BLOG_POSTS) {
      expect(post.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(Number.isNaN(new Date(post.datePublished).getTime())).toBe(false);
      expect(getBlogPost(post.slug)).toBe(post);
    }
  });

  it('has search-friendly metadata and body content', () => {
    for (const post of BLOG_POSTS) {
      expect(post.title.length).toBeLessThanOrEqual(46);
      expect(post.description.length).toBeGreaterThanOrEqual(80);
      expect(post.description.length).toBeLessThanOrEqual(160);
      expect(post.body.length).toBeGreaterThan(3);
      expect(post.related.length).toBeGreaterThan(0);
    }
  });

  it('keeps blog titles distinct from Lagos area landing-page titles', () => {
    const areaTitles = LAGOS_AREA_GUIDES.map(guide => `Shortlets in ${guide.name}, Lagos`);
    for (const post of BLOG_POSTS) {
      expect(areaTitles).not.toContain(post.title);
    }
  });

  it('does not describe every marketplace listing as HAMLET-verified', () => {
    for (const post of BLOG_POSTS) {
      for (const link of post.related) {
        expect(link.label).not.toMatch(/browse verified shortlets/i);
      }
    }

    const trustArticle = getBlogPost('shortlet-vs-hotel-in-lagos');
    const trustCopy = trustArticle?.body.map(block => block.type === 'p' ? block.text : '').join(' ') ?? '';
    expect(trustCopy).toContain('HAMLET-onboarded listings');
    expect(trustCopy).toContain('RayProp-sourced partner listings');
  });
});
