import { ScreenView } from './screen-view';

const SCREENS = ["welcome","consent","about-you","questions","generating","report","download","feedback","study"];

export const dynamicParams = false;

export function generateStaticParams() {
  return SCREENS.map(screen => ({ screen }));
}

export default function Page({ params }: { params: { screen: string } }) {
  return <ScreenView id={params.screen} />;
}
