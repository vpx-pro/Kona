import { Redirect } from 'expo-router';

// The tab button opens /spot/new directly; this only catches deep links to /spot.
export default function SpotTab() {
  return <Redirect href="/spot/new" />;
}
