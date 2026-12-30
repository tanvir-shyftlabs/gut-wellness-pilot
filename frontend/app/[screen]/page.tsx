import { ScreenView } from './screen-view';

const SCREENS = ["welcome","consent","about-you","questions","generating","report","download","feedback","study"];

export const dynamicParams = false;

export function generateStaticParams() {
  return SCREENS.map(screen => ({ screen }));
}

// AI-Pilot [AAP-844]: Next 16 passes params as a Promise; await it
export default async function Page({ params }: { params: Promise<{ screen: string }> }) {
  const { screen } = await params;
  return <ScreenView id={screen} />;
}
