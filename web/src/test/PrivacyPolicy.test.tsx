import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import PrivacyPolicy from '../pages/PrivacyPolicy';

describe('PrivacyPolicy', () => {
  it('renders the privacy policy and contact details', () => {
    render(
      <MemoryRouter>
        <PrivacyPolicy />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Privacy Policy' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '10. Your Privacy Rights' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'support@sptechsolution.com' }).getAttribute('href')).toBe(
      'mailto:support@sptechsolution.com',
    );
    expect(screen.getByRole('link', { name: 'Privacy Policy' }).getAttribute('href')).toBe('/privacy-policy');
  });
});
