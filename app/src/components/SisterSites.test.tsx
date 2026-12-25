import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { SISTER_SITES, SisterSites } from './SisterSites';

it('links to each site in a new tab without handing over the opener', () => {
  render(<SisterSites title="More to study" sites={['interview', 'diction']} />);
  for (const s of Object.values(SISTER_SITES)) {
    const a = screen.getByRole('link', { name: `Open ${s.name} (new tab)` });
    expect(a).toHaveAttribute('href', s.url);
    expect(a).toHaveAttribute('target', '_blank');
    expect(a).toHaveAttribute('rel', 'noopener noreferrer');
  }
});
