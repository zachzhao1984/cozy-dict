import { UpdatePreferences } from "cozydict-native";
import { mount, signal, Text, View } from "nsh";

function Fixture() {
  const result = signal("loading");
  void (async () => {
    await UpdatePreferences.load();
    await UpdatePreferences.save('{"automatic":true,"skipped":"1.2.3"}');
    result.set(await UpdatePreferences.load());
  })().catch((error) => result.set(`error: ${error}`));
  return <View><Text>{result()}</Text></View>;
}
mount(Fixture);
