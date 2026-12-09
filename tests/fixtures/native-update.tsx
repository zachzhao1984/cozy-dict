import { UpdatePreferences } from "cozydict-native";
import { mount, signal, Text, View } from "nsh";

function Fixture() {
  const result = signal("loading");
  void UpdatePreferences.load().then(() => result.set("loaded"), (error) => result.set(`error: ${error}`));
  return <View><Text>{result()}</Text></View>;
}
mount(Fixture);
