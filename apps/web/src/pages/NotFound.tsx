import { SearchX } from 'lucide-react';
import { ButtonLink, Card, Empty } from '../ui';

export const NotFound = ({ what = 'page' }: { what?: string }) => (
  <Card>
    <Empty
      icon={<SearchX />}
      title={`This ${what} isn't here`}
      action={
        <ButtonLink to="/" variant="primary">
          Go to home
        </ButtonLink>
      }
    >
      It may have been deleted, or the link might be wrong.
    </Empty>
  </Card>
);
