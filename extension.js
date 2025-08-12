var hx = require("hbuilderx");
const BuildPackager = require('./commands/build');

//该方法将在插件激活的时候调用
function activate(context) {
	const buildPackager = new BuildPackager()
	// 打包wgt
	let buildWgtCommand = hx.commands.registerCommand('extension.buildWgt', () => {
		buildPackager.build()
	});
	context.subscriptions.push(buildWgtCommand);
}
//该方法将在插件禁用的时候调用（目前是在插件卸载的时候触发）
function deactivate() {

}

module.exports = {
	activate,
	deactivate
}