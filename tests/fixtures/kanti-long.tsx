import { mount, signal, Text, View } from "nsh";
import { Button } from "../../src/ui";
import { pronounceExample } from "../../src/dictionary";

const status = signal("Ready");
const text = "The curious little cat walked across the sunny garden, then rested quietly beside the old wooden gate.";
function Fixture() {
  return <View>
    <Button label="Play long example" onPress={() => {
      status.set("Playing");
      void pronounceExample(text).then(() => status.set("Finished"), () => status.set("Failed"));
    }} />
    <Text>{status()}</Text>
  </View>;
}
mount(Fixture);
