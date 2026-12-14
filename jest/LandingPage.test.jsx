
import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import LandingPage from '../client/src/pages/LandingPage';

jest.mock('../client/src/components/ui/PaperPop', () => ({
  GlobalStyles: () => null,
  ChartPatterns: () => null,
  PopCard: ({ children }) => <div>{children}</div>,
  SketchButton: ({ children }) => <button>{children}</button>,
  teamMembers: [],
}));

describe('Landing Page Tests', () => {
  beforeEach(() => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
  });

  test('should render the main heading', () => {
    const heading = screen.getByRole('heading', {
      name: /master electrical & web concepts with real-time speed/i,
    });

    expect(heading).toBeInTheDocument();
  });

  test('should display the Login link', () => {
    const loginLink = screen.getByRole('link', {
      name: /log in/i,
    });

    expect(loginLink).toHaveAttribute('href', '/login');
  });

  test('should display the Features section', () => {
  expect(
    screen.getByRole('heading', {
      name: /quiz master platform toolkit/i,
    })
  ).toBeInTheDocument();
});

  test('should display the Syllabus section', () => {
    expect(
      document.getElementById('syllabus')
    ).toBeInTheDocument();
  });

  test('should display the Team section', () => {
    expect(
      document.getElementById('team')
    ).toBeInTheDocument();
  });

  test('should display the FAQ section', () => {
    expect(
      document.getElementById('faq')
    ).toBeInTheDocument();
  });
});
