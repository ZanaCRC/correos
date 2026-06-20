// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CodeBanner } from './CodeBanner';

afterEach(() => vi.restoreAllMocks());

describe('CodeBanner', () => {
  it('no renderiza nada si no hay código', () => {
    const { container } = render(<CodeBanner code={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('muestra el código y lo copia al portapapeles', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<CodeBanner code="445566" />);
    expect(screen.getByText('445566')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /copiar/i }));
    expect(writeText).toHaveBeenCalledWith('445566');
  });
});
