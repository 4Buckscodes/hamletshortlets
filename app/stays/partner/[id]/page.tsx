import type { Metadata } from 'next';
import { permanentRedirect } from 'next/navigation';

type Props = {
  params: Promise<{ id: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = {
  title: 'Stay details | HAMLET',
  robots: { index: false, follow: false },
};

export default async function LegacyProviderStayRedirect({ params, searchParams }: Props) {
  const { id } = await params;
  const raw = searchParams ? await searchParams : {};
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (Array.isArray(value)) value.forEach(item => query.append(key, item));
    else if (typeof value === 'string') query.set(key, value);
  }
  const suffix = query.size ? `?${query.toString()}` : '';
  permanentRedirect(`/stays/${encodeURIComponent(id)}${suffix}`);
}
