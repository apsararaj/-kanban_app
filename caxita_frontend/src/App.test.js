import { render, screen } from '@testing-library/react';
import App from './App';

test('renders login screen with title and inputs', () => {
  render(<App />);
  
  // Assert title is displayed
  const logoElement = screen.getByText(/Live/i);
  expect(logoElement).toBeInTheDocument();
  
  // Assert fields are displayed
  const emailLabel = screen.getByText(/Email Address/i);
  expect(emailLabel).toBeInTheDocument();

  const passwordLabel = screen.getByText('Password', { selector: 'label' });
  expect(passwordLabel).toBeInTheDocument();

  // Assert login button is displayed
  const buttonElement = screen.getByRole('button', { name: /Sign In/i });
  expect(buttonElement).toBeInTheDocument();
});
