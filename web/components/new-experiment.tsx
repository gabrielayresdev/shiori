'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';
import { ExperimentForm } from '@/components/experiment-form';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

// "Novo experimento" button that opens the form in place.
export function NewExperiment() {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button className="justify-self-start" onClick={() => setOpen(true)}>
        <Plus />
        Novo experimento
      </Button>
    );
  }
  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Novo experimento</CardTitle>
      </CardHeader>
      <CardContent>
        <ExperimentForm onDone={() => setOpen(false)} />
      </CardContent>
    </Card>
  );
}
