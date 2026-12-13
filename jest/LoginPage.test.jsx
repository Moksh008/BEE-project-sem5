
import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LoginPage from '../client/src/pages/LoginPage';
import { useAuth } from '../client/src/context/AuthContext';

jest.mock('../client/src/context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../client/src/components/ui/PaperPop', () => ({
  GlobalStyles: () => null,
  ChartPatterns: () => null,
  PopCard: ({ children }) => <div>{children}</div>,
  SketchButton: ({ children, ...props }) => (
    <button {...props}>{children}</button>
  ),
}));

jest.mock('../client/src/components/ui/HandDrawn', () => ({
  HandDrawnFilters: () => null,
}));

describe('Login Page Tests', () => {
  const mockAuth = {
    requestRegistrationOtp: jest.fn(),
    verifyRegistrationOtp: jest.fn(),
    loginWithPassword: jest.fn(),
    requestLoginOtp: jest.fn(),
    verifyLoginOtp: jest.fn(),
    requestPasswordReset: jest.fn(),
    confirmPasswordReset: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    useAuth.mockReturnValue(mockAuth);
  });

  const renderPage = () =>
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

  test('should display the Welcome Back heading', () => {
    renderPage();

    expect(
      screen.getByRole('heading', { name: /welcome back/i })
    ).toBeInTheDocument();
  });

  test('should display all authentication modes', () => {
    renderPage();

    expect(screen.getByRole('button', { name: /email otp login/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /password login/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /register/i })).toBeInTheDocument();
  });

  
test('should reject invalid email during OTP login', async () => {
  renderPage();

  fireEvent.change(screen.getByLabelText(/registered email/i), {
    target: { value: 'invalid-email' },
  });

  const form = screen.getByLabelText(/registered email/i).closest('form');

  fireEvent.submit(form);

  expect(
    await screen.findByText(/please enter a valid email address/i)
  ).toBeInTheDocument();

  expect(mockAuth.requestLoginOtp).not.toHaveBeenCalled();
});


  test('should request login OTP for a valid email', async () => {
    mockAuth.requestLoginOtp.mockResolvedValue('OTP sent successfully');

    renderPage();

    fireEvent.change(screen.getByLabelText(/registered email/i), {
      target: { value: 'riya@example.com' },
    });

    fireEvent.click(screen.getByRole('button', { name: /send otp to email/i }));

    await waitFor(() => {
      expect(mockAuth.requestLoginOtp).toHaveBeenCalledWith('riya@example.com');
    });

    expect(await screen.findByLabelText(/6-digit email otp/i)).toBeInTheDocument();
  });

  test('should reject an OTP containing fewer than 6 digits', async () => {
    mockAuth.requestLoginOtp.mockResolvedValue('OTP sent');

    renderPage();

    fireEvent.change(screen.getByLabelText(/registered email/i), {
      target: { value: 'riya@example.com' },
    });

    fireEvent.click(screen.getByRole('button', { name: /send otp to email/i }));

    await screen.findByLabelText(/6-digit email otp/i);

    fireEvent.change(screen.getByLabelText(/6-digit email otp/i), {
      target: { value: '123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /verify otp & sign in/i }));

    expect(
      await screen.findByText(/enter the 6-digit otp/i)
    ).toBeInTheDocument();

    expect(mockAuth.verifyLoginOtp).not.toHaveBeenCalled();
  });

  test('should verify valid OTP and navigate to dashboard', async () => {
    mockAuth.requestLoginOtp.mockResolvedValue('OTP sent');
    mockAuth.verifyLoginOtp.mockResolvedValue();

    renderPage();

    fireEvent.change(screen.getByLabelText(/registered email/i), {
      target: { value: 'riya@example.com' },
    });

    fireEvent.click(screen.getByRole('button', { name: /send otp to email/i }));

    await screen.findByLabelText(/6-digit email otp/i);

    fireEvent.change(screen.getByLabelText(/6-digit email otp/i), {
      target: { value: '123456' },
    });

    fireEvent.click(screen.getByRole('button', { name: /verify otp & sign in/i }));

    await waitFor(() => {
      expect(mockAuth.verifyLoginOtp).toHaveBeenCalledWith(
        'riya@example.com',
        '123456'
      );
    });
  });

  test('should validate registration password length', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /^register$/i }));

    fireEvent.change(screen.getByLabelText(/full name/i), {
      target: { value: 'Riya Yadav' },
    });

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'riya@example.com' },
    });

    fireEvent.change(screen.getByLabelText(/password \(min 6 chars\)/i), {
      target: { value: '123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /send verification otp/i }));

    expect(
      await screen.findByText(/password must be at least 6 characters/i)
    ).toBeInTheDocument();

    expect(mockAuth.requestRegistrationOtp).not.toHaveBeenCalled();
  });

  test('should submit valid password login', async () => {
    mockAuth.loginWithPassword.mockResolvedValue();

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /password login/i }));

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'riya@example.com' },
    });

    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'secret123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /sign in to dashboard/i }));

    await waitFor(() => {
      expect(mockAuth.loginWithPassword).toHaveBeenCalledWith(
        'riya@example.com',
        'secret123'
      );
    });
  });
});
