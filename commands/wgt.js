#!/usr/bin/env node

const fs = require("fs-extra");
const path = require("path");
const unzipper = require("unzipper");
const archiver = require("archiver");
const chalk = require("chalk");

/**
 * 为文件名添加时间戳
 * @param {string} filename 原文件名
 * @returns {string} 添加时间戳后的文件名
 */
function addTimestampToFilename(filename) {
  const timestamp = Date.now();
  const ext = path.extname(filename);
  const name = path.basename(filename, ext);
  return `${name}.${timestamp}${ext}`;
}

/**
 * 处理WGT文件
 * @param {string} wgtFilePath WGT文件路径
 */
async function processWgtFile(baseFilePath, wgtFilePath) {
  let tempDir = null;
  try {
    // 检查文件是否存在
    if (!(await fs.pathExists(wgtFilePath))) {
      console.error(chalk.red(`错误：文件 ${wgtFilePath} 不存在`));
      return false;
    }

    // 检查文件扩展名
    if (!wgtFilePath.endsWith(".wgt")) {
      console.error(chalk.red(`错误：文件 ${wgtFilePath} 不是.wgt文件`));
      return false;
    }

    // 创建临时目录
    tempDir = `temp_${Date.now()}`;
    await fs.ensureDir(tempDir);

    console.log(chalk.blue(`正在解压文件: ${wgtFilePath}`));

    // 解压WGT文件
    try {
      await fs
        .createReadStream(wgtFilePath)
        .pipe(unzipper.Extract({ path: tempDir }))
        .promise();
    } catch (error) {
      console.error(chalk.red(`解压文件失败: ${error.message}`));
      console.log(chalk.yellow("尝试使用其他解压方法..."));

      // 尝试使用adm-zip作为备选方案
      const AdmZip = require("adm-zip");
      const zip = new AdmZip(wgtFilePath);
      zip.extractAllTo(tempDir, true);
    }

    // 查找__uniappview.html文件
    let htmlFilePath = null;
    const findHtmlFile = async (dir) => {
      const files = await fs.readdir(dir);
      for (const file of files) {
        const filePath = path.join(dir, file);
        const stat = await fs.stat(filePath);

        if (stat.isDirectory()) {
          const found = await findHtmlFile(filePath);
          if (found) return found;
        } else if (file === "__uniappview.html") {
          return filePath;
        }
      }
      return null;
    };

    htmlFilePath = await findHtmlFile(tempDir);

    if (!htmlFilePath) {
      console.error(chalk.red("错误：未找到__uniappview.html文件"));
      return false;
    }

    console.log(chalk.green(`找到HTML文件: ${htmlFilePath}`));

    // 读取HTML文件内容
    let htmlContent = await fs.readFile(htmlFilePath, "utf8");

    // 查找需要修改的文件引用
    const jsPattern =
      /<script\s+src=["']([^"']*uni-app-view\.umd\.js[^"']*)["']/g;
    const cssPattern =
      /<link\s+rel=["']stylesheet["']\s+href=["']([^"']*app\.css[^"']*)["']/g;

    let jsMatch = jsPattern.exec(htmlContent);
    let cssMatch = cssPattern.exec(htmlContent);

    if (!jsMatch && !cssMatch) {
      console.warn(chalk.yellow("警告：未找到需要修改的JS或CSS文件引用"));
      return false;
    }

    // 处理JS文件
    if (jsMatch) {
      const oldJsPath = jsMatch[1];
      const oldJsFilename = path.basename(oldJsPath);
      const newJsFilename = addTimestampToFilename(oldJsFilename);

      // 查找并重命名JS文件
      let jsFileFound = false;
      const findAndRenameJsFile = async (dir) => {
        const files = await fs.readdir(dir);
        for (const file of files) {
          const filePath = path.join(dir, file);
          const stat = await fs.stat(filePath);

          if (stat.isDirectory()) {
            const found = await findAndRenameJsFile(filePath);
            if (found) return true;
          } else if (file === oldJsFilename) {
            const newJsFilePath = path.join(
              path.dirname(filePath),
              newJsFilename
            );
            await fs.move(filePath, newJsFilePath);
            jsFileFound = true;
            console.log(
              chalk.green(`重命名JS文件: ${oldJsFilename} -> ${newJsFilename}`)
            );
            return true;
          }
        }
        return false;
      };

      await findAndRenameJsFile(tempDir);

      if (jsFileFound) {
        // 更新HTML中的引用
        const newJsPath = oldJsPath.replace(oldJsFilename, newJsFilename);
        htmlContent = htmlContent.replace(
          jsPattern,
          `<script src="${newJsPath}"`
        );
        console.log(
          chalk.green(`更新JS文件引用: ${oldJsPath} -> ${newJsPath}`)
        );
      } else {
        console.warn(chalk.yellow(`警告：未找到JS文件 ${oldJsFilename}`));
      }
    }

    // 处理CSS文件
    if (cssMatch) {
      const oldCssPath = cssMatch[1];
      const oldCssFilename = path.basename(oldCssPath);
      const newCssFilename = addTimestampToFilename(oldCssFilename);

      // 查找并重命名CSS文件
      let cssFileFound = false;
      const findAndRenameCssFile = async (dir) => {
        const files = await fs.readdir(dir);
        for (const file of files) {
          const filePath = path.join(dir, file);
          const stat = await fs.stat(filePath);

          if (stat.isDirectory()) {
            const found = await findAndRenameCssFile(filePath);
            if (found) return true;
          } else if (file === oldCssFilename) {
            const newCssFilePath = path.join(
              path.dirname(filePath),
              newCssFilename
            );
            await fs.move(filePath, newCssFilePath);
            cssFileFound = true;
            console.log(
              chalk.green(
                `重命名CSS文件: ${oldCssFilename} -> ${newCssFilename}`
              )
            );
            return true;
          }
        }
        return false;
      };

      await findAndRenameCssFile(tempDir);

      if (cssFileFound) {
        // 更新HTML中的引用
        const newCssPath = oldCssPath.replace(oldCssFilename, newCssFilename);
        htmlContent = htmlContent.replace(
          cssPattern,
          `<link rel="stylesheet" href="${newCssPath}"`
        );
        console.log(
          chalk.green(`更新CSS文件引用: ${oldCssPath} -> ${newCssPath}`)
        );
      } else {
        console.warn(chalk.yellow(`警告：未找到CSS文件 ${oldCssFilename}`));
      }
    }

    // 写回修改后的HTML文件
    await fs.writeFile(htmlFilePath, htmlContent, "utf8");
    console.log(chalk.green("HTML文件已更新"));

    // 创建新的WGT文件
    const baseName = path.basename(wgtFilePath, ".wgt");
    const newWgtFile = `${baseName}_fix.wgt`;
		const destWgtFilePath = `${baseFilePath}/${newWgtFile}`;

    console.log(chalk.blue(`正在创建新的WGT文件: ${newWgtFile}`));

    // 创建压缩文件
    const output = fs.createWriteStream(destWgtFilePath);
    const archive = archiver("zip", {
      zlib: { level: 9 },
    });

    output.on("close", () => {
      console.log(chalk.green(`成功创建修复后的WGT文件: ${destWgtFilePath}`));
    });

    archive.on("error", (err) => {
      throw err;
    });

    archive.pipe(output);

    // 添加文件到压缩包
    const addFilesToArchive = async (dir, baseDir = "") => {
      const files = await fs.readdir(dir);
      for (const file of files) {
        const filePath = path.join(dir, file);
        const stat = await fs.stat(filePath);
        const relativePath = path.join(baseDir, file);

        if (stat.isDirectory()) {
          await addFilesToArchive(filePath, relativePath);
        } else {
          archive.file(filePath, { name: relativePath });
        }
      }
    };

    await addFilesToArchive(tempDir);
    await archive.finalize();

    return true;
  } catch (error) {
    console.error(chalk.red(`处理过程中发生错误: ${error.message}`));
    return false;
  } finally {
    // 清理临时目录
    try {
      if (tempDir && (await fs.pathExists(tempDir))) {
        await fs.remove(tempDir);
        console.log(chalk.blue(`已清理临时目录: ${tempDir}`));
      }
    } catch (cleanupError) {
      console.warn(chalk.yellow(`清理临时目录时出错: ${cleanupError.message}`));
    }
  }
}

/**
 * 主函数
 */
async function fixWgt(baseFilePath, wgtPath) {
  // const args = process.argv.slice(2);

  // if (args.length === 0) {
  //   console.log(chalk.blue("=== WGT文件修复工具 ==="));
  //   console.log(chalk.yellow("使用方法: node wgt_fix_tool.js <wgt文件路径>"));
  //   console.log(chalk.yellow("示例: node wgt_fix_tool.js __UNI__1350F47.wgt"));
  //   process.exit(1);
  // }

  const success = await processWgtFile(baseFilePath, wgtPath);

  if (success) {
    console.log(chalk.green("处理完成！"));
  } else {
    console.log(chalk.red("处理失败！"));
    process.exit(1);
  }
}

module.exports = { processWgtFile, addTimestampToFilename, fixWgt };
