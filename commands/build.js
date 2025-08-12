const hx = require("hbuilderx");
const { getWorkspaceFolderData, getManifestData } = require("../utils/hx");
const { fixWgt } = require("./wgt.js");

function BuildPackager() {
  this.timer = null;
  this.timer2 = null;
  this.seconds = 0;
  this.myStatusBarItem = null;
}

BuildPackager.prototype.build = async function () {
  try {
    const [appid] = await getManifestData([
      "appid",
    ]);
    if (!appid) {
      throw new Error("Manifest data is incomplete");
    }
    const fileName = `${appid}.wgt`;
    const activeFolderPath = (await getWorkspaceFolderData("uri")).path.replace(
      /^\//,
      ""
    );
    const releasePath = activeFolderPath + "/unpackage/release";
    fixWgt(releasePath, releasePath + '/' + fileName);
  } catch (e) {
    console.log(e);
  }
};

module.exports = BuildPackager;
