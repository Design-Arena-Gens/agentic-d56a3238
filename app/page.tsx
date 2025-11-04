import DealsList from './ui/DealsList';

export const revalidate = 300; // ISR every 5 minutes

export default async function Page() {
  return <DealsList />;
}
