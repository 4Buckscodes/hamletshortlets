-- Public RayProp search orders by position; without this index every page read sorted all cached
-- summaries (~290 ms). With it the first page is read in under a millisecond.
create index if not exists provider_listings_provider_position_idx
  on public.provider_listings (provider, position);
