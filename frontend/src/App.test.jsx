import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from './App';

describe('App smoke test', () => {
  it('renders the Midnight login screen and switches to 2-step register', () => {
    render(<App />);
    expect(screen.getByPlaceholderText(/Enter username or email/i)).toBeTruthy();
    expect(screen.getByPlaceholderText(/Enter password/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Sign In/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Create Account/i }));
    expect(screen.getByPlaceholderText(/Jotiram Shinde/i)).toBeTruthy();
    expect(screen.getByText(/Select department/i)).toBeTruthy();
  });
});
