import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import AiExplain from '../components/AiExplain';
import QuickEntry from '../components/QuickEntry';
import AssistantPage from '../pages/AssistantPage';
import { api } from '../lib/api';

vi.mock('../lib/api', () => ({
  api: {
    parseReading: vi.fn(),
    chatHistory: vi.fn(),
    sendChat: vi.fn(),
    clearChat: vi.fn(),
    deleteMemory: vi.fn(),
  },
}));

const DISCLAIMER = 'Written by AI from your readings. Not medical advice.';

beforeEach(() => vi.clearAllMocks());

describe('AiExplain', () => {
  test('shows the explanation and the disclaimer', async () => {
    const user = userEvent.setup();
    render(<AiExplain load={vi.fn().mockResolvedValue({ text: 'Your after-lunch readings run highest.' })} />);
    await user.click(screen.getByRole('button', { name: 'Explain this report' }));
    expect(await screen.findByText('Your after-lunch readings run highest.')).toBeInTheDocument();
    expect(screen.getByText(DISCLAIMER)).toBeInTheDocument();
  });

  test('a doctor sees a note written for them', async () => {
    const user = userEvent.setup();
    const note = "Written by AI from the patient's readings. Check the data before acting on it.";
    render(<AiExplain load={vi.fn().mockResolvedValue({ text: 'Summary.' })} disclaimer={note} />);
    await user.click(screen.getByRole('button', { name: 'Explain this report' }));
    expect(await screen.findByText(note)).toBeInTheDocument();
    expect(screen.queryByText(DISCLAIMER)).not.toBeInTheDocument();
  });

  test('shows the error when it fails', async () => {
    const user = userEvent.setup();
    render(<AiExplain load={vi.fn().mockRejectedValue(new Error('The AI assistant is unavailable right now.'))} />);
    await user.click(screen.getByRole('button', { name: 'Explain this report' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The AI assistant is unavailable right now.');
  });
});

describe('QuickEntry', () => {
  test('turns words into a draft for the form', async () => {
    const draft = { date: '2026-10-14', slot: 'after_lunch', value: 142 };
    api.parseReading.mockResolvedValue({ draft, errors: {} });
    const onDraft = vi.fn();
    const user = userEvent.setup();
    render(<QuickEntry onDraft={onDraft} />);
    await user.type(screen.getByLabelText('Type a reading'), '142 after lunch yesterday');
    await user.click(screen.getByRole('button', { name: 'Fill in the form' }));
    expect(api.parseReading).toHaveBeenCalledWith('142 after lunch yesterday');
    expect(onDraft).toHaveBeenCalledWith(draft, {});
    expect(await screen.findByText('Check the details below, then press Save reading.')).toBeInTheDocument();
  });

  test('shows why it could not read the words', async () => {
    api.parseReading.mockRejectedValue(new Error('I couldn\'t find a reading in that.'));
    const user = userEvent.setup();
    render(<QuickEntry onDraft={vi.fn()} />);
    await user.type(screen.getByLabelText('Type a reading'), 'hello');
    await user.click(screen.getByRole('button', { name: 'Fill in the form' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('I couldn\'t find a reading in that.');
  });
});

describe('AssistantPage', () => {
  const note = { id: 7, fact: 'Walks after dinner', createdAt: '2026-12-14T10:00:00Z' };

  test('sends a message and shows the reply', async () => {
    api.chatHistory.mockResolvedValue({ messages: [], memories: [] });
    let answer;
    api.sendChat.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const user = userEvent.setup();
    render(<AssistantPage />);
    await user.type(await screen.findByLabelText('Message Sweety'), 'How was my week?');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(screen.getByText('How was my week?')).toBeInTheDocument();
    expect(api.sendChat).toHaveBeenCalledWith('How was my week?');
    answer({ reply: 'Your week was steady.', memories: [note] });
    expect(await screen.findByText('Your week was steady.')).toBeInTheDocument();
    expect(screen.getByText('Walks after dinner')).toBeInTheDocument();
  });

  test('shows what it remembers and can forget a note', async () => {
    api.chatHistory.mockResolvedValue({
      messages: [{ role: 'assistant', content: 'Hello again!', createdAt: '2026-12-14T10:00:00Z' }],
      memories: [note],
    });
    api.deleteMemory.mockResolvedValue(null);
    const user = userEvent.setup();
    render(<AssistantPage />);
    expect(await screen.findByText('Hello again!')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Forget: Walks after dinner' }));
    expect(api.deleteMemory).toHaveBeenCalledWith(7);
    expect(await screen.findByText('Sweety will remember useful things you tell it, like your routine.')).toBeInTheDocument();
  });

  test('waits for the history before sending', async () => {
    let loaded;
    api.chatHistory.mockReturnValue(new Promise((resolve) => (loaded = resolve)));
    render(<AssistantPage />);
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    loaded({ messages: [], memories: [] });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled());
  });

  test('a failed message shows the error and keeps the text', async () => {
    api.chatHistory.mockResolvedValue({ messages: [], memories: [] });
    api.sendChat.mockRejectedValue(new Error('The AI assistant is unavailable right now.'));
    const user = userEvent.setup();
    render(<AssistantPage />);
    await user.type(await screen.findByLabelText('Message Sweety'), 'Hi');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The AI assistant is unavailable right now.');
    expect(screen.getByLabelText('Message Sweety')).toHaveValue('Hi');
  });
});
