import { getCurrentUser } from "@/modules/access";

import { getHomeOverviewFor } from "../service";
import { HomeView } from "./home-view";

export async function HomeScreen() {
  const overview = await getHomeOverviewFor(await getCurrentUser());
  return <HomeView overview={overview} />;
}
