import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * Tests for client/src/pages/ProfilePage.tsx
 * This page was implemented by riyagarg-30 (commit 38221f1).
 * The shared UI kit (PaperPop) and the auth context belong to other
 * contributors, so they are mocked instead of being tested here.
 */

const mockNavigate = jest.fn();
const mockLogout = jest.fn();
const mockChangePassword = jest.fn();

const mockAuth = {
  user: {
    username: 'riya',
    email: 'riya@example.com',
    role: 'student',
    provider: 'password',
    uid: 'uid-123',
    isEmailVerified: true,
    hasPassword: true,
  },
  logout: mockLogout,
  changePassword: mockChangePassword,
};

const mockRealtime = {
  completedCount: 7,
  avgScore: 85,
  bestScore: 92,
};

jest.mock('../client/src/context/AuthContext', () => ({
  useAuth: () => mockAuth,
}));

jest.mock('../client/src/components/ui/PaperPop', () => ({
  GlobalStyles: () => null,
  ChartPatterns: () => null,
  Sidebar: () => null,
  PopCard: ({ children }) => <div>{children}</div>,
  SketchButton: ({ children, icon: Icon, variant, ...rest }) => <button {...rest}>{children}</button>,
  useRealtimeStats: () => mockRealtime,
}));

jest.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

import ProfilePage from '../client/src/pages/ProfilePage';

function resetAuthUser(overrides = {}) {
  mockAuth.user = {
    username: 'riya',
    email: 'riya@example.com',
    role: 'student',
    provider: 'password',
    uid: 'uid-123',
    isEmailVerified: true,
    hasPassword: true,
    ...overrides,
  };
}

beforeEach(() => {
  resetAuthUser();
  mockChangePassword.mockReset();
  mockLogout.mockReset();
  mockNavigate.mockReset();
  mockRealtime.completedCount = 7;
  mockRealtime.avgScore = 85;
  mockRealtime.bestScore = 92;
});

describe('ProfilePage – account details', () => {
  it('shows the signed-in user name, email and uid', () => {
    render(<ProfilePage />);

    expect(screen.getByRole('heading', { name: 'riya' })).toBeInTheDocument();
    expect(screen.getByText(/riya@example\.com/)).toBeInTheDocument();
    expect(screen.getByText(/UID: uid-123/)).toBeInTheDocument();
  });

  it('shows the Student badge and the email & password provider badge', () => {
    render(<ProfilePage />);

    expect(screen.getByText('Student')).toBeInTheDocument();
    expect(screen.getByText('Email & Password')).toBeInTheDocument();
  });

  it('shows the Administrator badge and admin panel button for an admin', async () => {
    resetAuthUser({ role: 'admin' });
    render(<ProfilePage />);

    expect(screen.getByText('Administrator')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Open Admin Panel/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/admin');
  });

  it('shows the email verified badge only when the email is verified', () => {
    const { unmount } = render(<ProfilePage />);
    expect(screen.getByText('Email Verified')).toBeInTheDocument();
    unmount();

    resetAuthUser({ isEmailVerified: false });
    render(<ProfilePage />);
    expect(screen.queryByText('Email Verified')).not.toBeInTheDocument();
  });

  it('falls back to Scholar / placeholder values when data is missing', () => {
    resetAuthUser({ username: '', email: undefined, uid: undefined });
    render(<ProfilePage />);

    expect(screen.getByRole('heading', { name: 'Scholar' })).toBeInTheDocument();
    expect(screen.getByText(/No email on file/)).toBeInTheDocument();
    expect(screen.getByText(/UID: —/)).toBeInTheDocument();
  });

  it('calls logout when the Logout button is clicked', async () => {
    render(<ProfilePage />);

    await userEvent.click(screen.getByRole('button', { name: /Logout/i }));
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });
});

describe('ProfilePage – live statistics', () => {
  it('renders the realtime stats', () => {
    render(<ProfilePage />);

    expect(screen.getByText('Quizzes Completed')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText('85%')).toBeInTheDocument();
    expect(screen.getByText('92%')).toBeInTheDocument();
  });

  it('shows a dash instead of a percentage when there is no score yet', () => {
    mockRealtime.avgScore = 0;
    mockRealtime.bestScore = 0;
    render(<ProfilePage />);

    expect(screen.queryByText('0%')).not.toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBe(2);
  });
});

describe('ProfilePage – password form', () => {
  it('shows the current password field when the account has a password', () => {
    render(<ProfilePage />);

    expect(screen.getByRole('heading', { name: 'Change Password' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Current Password')).toBeInTheDocument();
  });

  it('hides the current password field when the account has no password yet', () => {
    resetAuthUser({ hasPassword: false });
    render(<ProfilePage />);

    expect(screen.getByRole('heading', { name: 'Set Account Password' })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Current Password')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Set Password' })).toBeInTheDocument();
  });

  it('asks for the current password when the account has one', async () => {
    render(<ProfilePage />);

    await userEvent.type(screen.getByPlaceholderText('New Password (min 6 chars)'), 'newpass1');
    await userEvent.type(screen.getByPlaceholderText('Confirm New Password'), 'newpass1');

    // Submit the form directly: the empty (required) field would block a click in a browser.
    fireEvent.submit(screen.getByRole('button', { name: 'Update Password' }).closest('form'));

    expect(await screen.findByText('Please enter your current password.')).toBeInTheDocument();
    expect(mockChangePassword).not.toHaveBeenCalled();
  });

  it('rejects a new password shorter than 6 characters', async () => {
    render(<ProfilePage />);

    await userEvent.type(screen.getByPlaceholderText('Current Password'), 'oldpass1');
    await userEvent.type(screen.getByPlaceholderText('New Password (min 6 chars)'), 'abc');
    await userEvent.type(screen.getByPlaceholderText('Confirm New Password'), 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Update Password' }));

    expect(
      await screen.findByText('New password must be at least 6 characters long.')
    ).toBeInTheDocument();
    expect(mockChangePassword).not.toHaveBeenCalled();
  });

  it('rejects when the confirmation does not match', async () => {
    render(<ProfilePage />);

    await userEvent.type(screen.getByPlaceholderText('Current Password'), 'oldpass1');
    await userEvent.type(screen.getByPlaceholderText('New Password (min 6 chars)'), 'newpass1');
    await userEvent.type(screen.getByPlaceholderText('Confirm New Password'), 'newpass2');
    await userEvent.click(screen.getByRole('button', { name: 'Update Password' }));

    expect(
      await screen.findByText('New password and confirmation do not match.')
    ).toBeInTheDocument();
    expect(mockChangePassword).not.toHaveBeenCalled();
  });

  it('sends the password to changePassword and shows the success message', async () => {
    mockChangePassword.mockResolvedValue('Password updated successfully.');
    render(<ProfilePage />);

    await userEvent.type(screen.getByPlaceholderText('Current Password'), 'oldpass1');
    await userEvent.type(screen.getByPlaceholderText('New Password (min 6 chars)'), 'newpass1');
    await userEvent.type(screen.getByPlaceholderText('Confirm New Password'), 'newpass1');
    await userEvent.click(screen.getByRole('button', { name: 'Update Password' }));

    expect(await screen.findByText('Password updated successfully.')).toBeInTheDocument();
    expect(mockChangePassword).toHaveBeenCalledWith('oldpass1', 'newpass1');

    // The fields are cleared after a successful update.
    expect(screen.getByPlaceholderText('Current Password')).toHaveValue('');
    expect(screen.getByPlaceholderText('New Password (min 6 chars)')).toHaveValue('');
  });

  it('shows the error message when changePassword rejects', async () => {
    mockChangePassword.mockRejectedValue(new Error('Current password is incorrect.'));
    render(<ProfilePage />);

    await userEvent.type(screen.getByPlaceholderText('Current Password'), 'wrongpass');
    await userEvent.type(screen.getByPlaceholderText('New Password (min 6 chars)'), 'newpass1');
    await userEvent.type(screen.getByPlaceholderText('Confirm New Password'), 'newpass1');
    await userEvent.click(screen.getByRole('button', { name: 'Update Password' }));

    expect(await screen.findByText('Current password is incorrect.')).toBeInTheDocument();
  });

  it('shows a generic message when changePassword rejects without a message', async () => {
    mockChangePassword.mockRejectedValue({});
    render(<ProfilePage />);

    await userEvent.type(screen.getByPlaceholderText('Current Password'), 'oldpass1');
    await userEvent.type(screen.getByPlaceholderText('New Password (min 6 chars)'), 'newpass1');
    await userEvent.type(screen.getByPlaceholderText('Confirm New Password'), 'newpass1');
    await userEvent.click(screen.getByRole('button', { name: 'Update Password' }));

    expect(await screen.findByText('Could not update password.')).toBeInTheDocument();
  });

  it('shows "Saving..." while the request is in flight', async () => {
    let resolveRequest;
    mockChangePassword.mockImplementation(
      () => new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );
    render(<ProfilePage />);

    await userEvent.type(screen.getByPlaceholderText('Current Password'), 'oldpass1');
    await userEvent.type(screen.getByPlaceholderText('New Password (min 6 chars)'), 'newpass1');
    await userEvent.type(screen.getByPlaceholderText('Confirm New Password'), 'newpass1');
    await userEvent.click(screen.getByRole('button', { name: 'Update Password' }));

    expect(await screen.findByRole('button', { name: 'Saving...' })).toBeDisabled();

    resolveRequest('Password updated successfully.');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Update Password' })).toBeEnabled()
    );
  });
});
