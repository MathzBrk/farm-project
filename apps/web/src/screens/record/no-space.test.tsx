import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';

import { Toaster } from '@/components/ui/sonner';
import { animalViews } from '@/herd/animal-view';
import { type Herd, HerdContext } from '@/herd/herd-context';
import type { HerdOperation } from '@/herd/operations';
import { sampleHerd } from '@/mock/sample-herd';
import { ANIMAL } from '@/mock/sample-ids';
import { CalvingForm } from '@/screens/calving/CalvingForm';
import { NewAnimalForm } from '@/screens/new-animal/NewAnimalForm';

import { aHerd, NO_PHOTOS } from '../../../test/a-herd';
import { PhotoForm } from './PhotoForm';
import { PregnancyForm } from './PregnancyForms';

const animals = animalViews(sampleHerd('2026-12-14'), NO_PHOTOS, '2026-12-14');

/** A phone where no photo fits. It keeps what was saved. */
class FullPhone {
  readonly saved: (readonly HerdOperation[])[] = [];

  readonly record: Herd['record'] = (operations, photos) => {
    if (photos && photos.size > 0) return Promise.resolve('NO_SPACE_FOR_PHOTO');
    this.saved.push(operations);
    return Promise.resolve(null);
  };
}

const formOn = (
  { record }: Pick<FullPhone, 'record'>,
  form: ReactElement,
  animalId: string = ANIMAL.estrela31,
) => (
  <HerdContext value={aHerd({ animals, record })}>
    <MemoryRouter initialEntries={['/form']}>
      <Routes>
        <Route element={<Outlet context={animals.find(({ id }) => id === animalId)} />}>
          <Route path="form" element={form} />
        </Route>
        <Route path="*" element={<p>Outra tela</p>} />
      </Routes>
    </MemoryRouter>
  </HerdContext>
);

const choosePhoto = (field: HTMLElement) =>
  fireEvent.change(field, {
    target: { files: [new File(['cow'], 'cow.jpg', { type: 'image/jpeg' })] },
  });

const MESSAGE = 'A foto não coube neste celular. Nada foi salvo ainda.';

describe('a photo that does not fit', () => {
  it('keeps the answers of an event, and saves it without the photo', async () => {
    const phone = new FullPhone();
    render(formOn(phone, <PregnancyForm />));
    fireEvent.click(screen.getByRole('radio', { name: 'Ontem' }));
    choosePhoto(screen.getByLabelText('Tirar foto'));
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(MESSAGE)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Ontem' })).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Salvar sem a foto' }));

    expect(await screen.findByText('Outra tela')).toBeInTheDocument();
    expect(phone.saved.flat().map(({ type }) => type)).toEqual(['registerPregnancy']);
  });

  it('saves a calving without the photo of the calf', async () => {
    const phone = new FullPhone();
    render(formOn(phone, <CalvingForm />, ANIMAL.estrela));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Macho' }));
    choosePhoto(screen.getByLabelText('Tirar foto'));
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar parto' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Salvar sem a foto' }));

    expect(await screen.findByText('Outra tela')).toBeInTheDocument();
    expect(phone.saved.flat().map(({ type }) => type)).toEqual(['registerCalving']);
  });

  it('offers it only in the last step of a calving', async () => {
    render(formOn(new FullPhone(), <CalvingForm />, ANIMAL.estrela));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Macho' }));
    choosePhoto(screen.getByLabelText('Tirar foto'));
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar parto' }));
    await screen.findByText(MESSAGE);

    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));

    expect(screen.queryByText(MESSAGE)).not.toBeInTheDocument();
  });

  it('saves a new animal without its photo', async () => {
    const phone = new FullPhone();
    render(formOn(phone, <NewAnimalForm />));
    choosePhoto(screen.getByLabelText('Tirar foto'));
    fireEvent.click(await screen.findByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Macho' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('radio', { name: /Já estava/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Salvar sem a foto' }));

    expect(await screen.findByText('Outra tela')).toBeInTheDocument();
    expect(phone.saved.flat().map(({ type }) => type)).toEqual(['registerAnimal']);
  });

  it('only says so in a form that is only for a photo', async () => {
    render(formOn(new FullPhone(), <PhotoForm />));
    choosePhoto(screen.getByLabelText('Tirar foto'));

    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText(MESSAGE)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Salvar sem a foto' })).not.toBeInTheDocument();
  });

  it('takes the message away when another photo is chosen', async () => {
    render(formOn(new FullPhone(), <PregnancyForm />));
    choosePhoto(screen.getByLabelText('Tirar foto'));
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));
    await screen.findByText(MESSAGE);

    choosePhoto(screen.getByLabelText('Da galeria'));

    expect(await screen.findByRole('button', { name: 'Salvar' })).toBeEnabled();
    expect(screen.queryByText(MESSAGE)).not.toBeInTheDocument();
  });

  it('records once when "Salvar sem a foto" is tapped twice', async () => {
    const saved: unknown[] = [];
    const phone = new FullPhone();
    const record: Herd['record'] = (operations, photos) => {
      if (photos && photos.size > 0) return phone.record(operations, photos);
      saved.push(operations);
      return new Promise(() => undefined);
    };
    render(formOn({ record }, <PregnancyForm />));
    choosePhoto(screen.getByLabelText('Tirar foto'));
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));
    const button = await screen.findByRole('button', { name: 'Salvar sem a foto' });
    fireEvent.click(button);

    fireEvent.click(button);

    expect(saved).toHaveLength(1);
  });

  it('offers nothing while an answer is wrong', async () => {
    render(formOn(new FullPhone(), <PregnancyForm />));
    choosePhoto(screen.getByLabelText('Tirar foto'));
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));
    await screen.findByRole('button', { name: 'Salvar sem a foto' });
    fireEvent.click(screen.getByRole('radio', { name: 'Outro dia' }));

    fireEvent.change(screen.getByLabelText('Quando? Data'), { target: { value: '0026-12-14' } });

    expect(screen.getByRole('button', { name: 'Confira o ano dessa data' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Salvar sem a foto' })).not.toBeInTheDocument();
  });

  it('tells who already left the form that nothing was saved', async () => {
    const saving = Promise.withResolvers<'NO_SPACE_FOR_PHOTO'>();
    render(
      <>
        {formOn({ record: () => saving.promise }, <PregnancyForm />)}
        <Toaster />
      </>,
    );
    choosePhoto(screen.getByLabelText('Tirar foto'));
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    saving.resolve('NO_SPACE_FOR_PHOTO');

    expect(
      await screen.findByText('A foto não coube neste celular. Nada foi salvo.'),
    ).toBeInTheDocument();
  });

  it('speaks of both photos of twins', async () => {
    render(formOn(new FullPhone(), <CalvingForm />, ANIMAL.estrela));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: /gêmeos|outro bezerro|mais um/i }));
    for (const male of screen.getAllByRole('radio', { name: 'Macho' })) fireEvent.click(male);
    choosePhoto(screen.getAllByLabelText('Tirar foto')[0] ?? document.body);
    await screen.findByRole('button', { name: 'Salvar parto' });
    choosePhoto(screen.getByLabelText('Tirar foto'));

    fireEvent.click(await screen.findByRole('button', { name: 'Salvar parto' }));

    expect(await screen.findByRole('button', { name: 'Salvar sem as fotos' })).toBeInTheDocument();
    expect(screen.getByText(/^As fotos não couberam neste celular/)).toBeInTheDocument();
  });
});
