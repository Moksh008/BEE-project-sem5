import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DashboardPage from '../client/src/pages/DashboardPage';
import { useAuth } from '../client/src/context/AuthContext';

jest.mock('../client/src/context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../client/src/components/ui/PaperPop', () => ({
  GlobalStyles: () => null,
  ChartPatterns: () => null,
  SketchButton: ({ children, variant: _variant, icon: _icon, ...props }) => (
    <button {...props}>{children}</button>
  ),
  TimeToggle: ({ active, onChange }) => (
    <div data-testid="time-toggle" data-active={active}>
      <button type="button" onClick={() => onChange('Daily')}>
        Daily
      </button>
      <button type="button" onClick={() => onChange('Monthly')}>
        Monthly
      </button>
      <button type="button" onClick={() => onChange('Yearly')}>
        Yearly
      </button>
    </div>
  ),
  Sidebar: ({ active, setActive }) => (
    <aside data-testid="sidebar" data-active={active}>
      {['Dashboard', 'Analytics', 'Leaderboard', 'Messages', 'Settings'].map((tab) => (
        <button key={tab} type="button" onClick={() => setActive(tab)}>
          {tab}
        </button>
      ))}
    </aside>
  ),
  OverviewView: ({ timeRange }) => (
    <div data-testid="overview-view">Overview - {timeRange}</div>
  ),
  AnalyticsView: ({ timeRange }) => (
    <div data-testid="analytics-view">Analytics - {timeRange}</div>
  ),
  TeamView: () => <div data-testid="team-view">Leaderboard View</div>,
  MessagesView: () => <div data-testid="messages-view">Messages View</div>,
  SettingsView: () => <div data-testid="settings-view">Settings View</div>,
}));

describe('Dashboard Page Tests', () => {
  const mockLogout = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    useAuth.mockReturnValue({
      user: { username: 'Riya', role: 'student' },
      logout: mockLogout,
    });
  });

  const renderPage = () =>
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

  test('should render welcome heading with username and fallback to Scholar', () => {
    const { unmount } = renderPage();

    expect(
      screen.getByRole('heading', { name: /welcome back,\s*riya\s*!/i })
    ).toBeInTheDocument();

    unmount();
    useAuth.mockReturnValue({
      user: null,
      logout: mockLogout,
    });

    renderPage();
    expect(
      screen.getByRole('heading', { name: /welcome back,\s*scholar\s*!/i })
    ).toBeInTheDocument();
  });

  test('should display quiz navigation links and hide Admin Panel for non-admin users', () => {
    renderPage();

    const startQuizLink = screen.getByRole('link', { name: /start quiz/i });
    const launchQuizLink = screen.getByRole('link', { name: /launch quiz module/i });

    expect(startQuizLink).toHaveAttribute('href', '/quiz');
    expect(launchQuizLink).toHaveAttribute('href', '/quiz');
    expect(screen.queryByRole('link', { name: /admin panel/i })).not.toBeInTheDocument();
  });

  test('should display Admin Panel link when user role is admin', () => {
    useAuth.mockReturnValue({
      user: { username: 'AdminUser', role: 'admin' },
      logout: mockLogout,
    });

    renderPage();

    const adminLink = screen.getByRole('link', { name: /admin panel/i });
    expect(adminLink).toBeInTheDocument();
    expect(adminLink).toHaveAttribute('href', '/admin');
  });

  test('should switch dashboard views and propagate timeRange changes', () => {
    renderPage();

    expect(screen.getByTestId('overview-view')).toHaveTextContent('Overview - Daily');
    expect(screen.getByTestId('time-toggle')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Monthly' }));
    expect(screen.getByTestId('overview-view')).toHaveTextContent('Overview - Monthly');

    fireEvent.click(screen.getByRole('button', { name: 'Analytics' }));
    expect(screen.getByTestId('analytics-view')).toHaveTextContent('Analytics - Monthly');
    expect(screen.queryByTestId('time-toggle')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Leaderboard' }));
    expect(screen.getByTestId('team-view')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Messages' }));
    expect(screen.getByTestId('messages-view')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByTestId('settings-view')).toBeInTheDocument();
  });

  test('should call logout when Logout button is clicked', () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /logout/i }));

    expect(mockLogout).toHaveBeenCalledTimes(1);
  });
});
