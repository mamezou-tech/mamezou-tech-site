---
title: 無料のOSSツールSysONで始めるSysMLv2モデリング（７）〜 ActionFlowの作成２
author: yasumasa-takahashi
date: 2026-12-25
tags: [SysON,SysMLv2,MBSE,モデリング]
image: true
---

久々の投稿になります。
前回までは v2025.8.0を使用していましたが、執筆時点の最新版は v2026.11.0になりました。
約1年が経過し、新機能の実装や改善が進んでいます。
今回の記事では v2026.11.0を使用します。

@[og](/blogs/2026/02/12/sysmlv2-tool-syson-actionflow/)

前回の記事での次回予告は State Definitionや State Usageを予定していましたが、今回は v2025.8.0から v2026.11.0の差分をみていきたいと思います。

## テーマの設定

見た目の大きな変更点は、テーマが設定されて要素が色付けされている点です。
以前はすべて白抜き黒枠だったのですが、Part、Action、State、Use Caseなどがひと目で区別がつくようになりました。
SysML v2は GeneralViewに様々な種類の要素を混在して表示することもあるため、区別がつきやすくなることはとても助かります。

![theme colors](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/theme.png)

白抜き黒枠で表示されている場合は、画面上部ツールバーにあるプロジェクト名横のケバブボタン（︙）をクリックし"Settings"を選択してください。
設定タブの”APPEARANCES”で、"SysON standard diagrams theme"のチェックボックスをONにすると色が付きます。

![set theme](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/set-theme.png)

Part Definitionや Part Usageなど構造のモデリングにおける基本操作に変更はありません。
これまでの解説記事を参考にしていただければ問題なくモデリング出来ます。
機能の実装が進んでいるのは振舞いのモデリングです。

前回作成した2つの ActionFlowと同じ図を作成してみましょう。

## Action Flowを作成する（その１）再

"[Introduction to the SysML v2 Language Textual Notation](https://github.com/Systems-Modeling/SysML-v2-Release/blob/2025-12/doc/Intro%20to%20the%20SysML%20v2%20Language-Textual%20Notation.pdf)" スライド30の図を作成します。

![slide30](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/slide30.png)

前回と同様に作図します。

"scene"から"focus"の入力 Itemに bindを作成する際のメニューに、"New Binding Connector As Usage (bind)"の表示が出ないことに気が付きます。

![bind connector](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/nobind.png)

ちょっとした不具合と思われます。
v2025.8.0では表示されていたので、今後のリリースで修正されるでしょう。
ここでは回避方法を考えます。

Action Usageの Item間でドラッグ＆ドロップする場合はメニューに"New Binding Connector As Usage (bind)"が表示されます。
一旦、"focus"の入出力間にbindを作成し、作成したbindの一方を"TakePicture"の"scene"にドラッグ＆ドロップします。
"TakePicture"の"scene"と"focus"の"scene"間にbindを作成できました。

![move bind connector](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/movebind.png)

"shoot"の"picture"と"TakePicture"の"picture"間も同様にすれば問題なく作図できました。

![slide30 by syson](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/slide30-syson.png)

## Action Flowを作成する（その２）再

"[Intro to the SysML v2 Language-Graphical Notation.pdf](https://github.com/Systems-Modeling/SysML-v2-Release/blob/2025-12/doc/Intro%20to%20the%20SysML%20v2%20Language-Graphical%20Notation.pdf)" スライド58の図を作図します。

![slide58](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/slide58.png)

前回の手順に従って同じところまで作図を進めます。
今回使用している v2026.11.0では Fork Nodeや Join Nodeを回転できるようになっています。
Fork Nodeを選択後右クリックしてコンテキストメニューを表示します。
コンテキストメニューから"Edit" > "Rotate"を選択すると、Fork Nodeが90度回転します。

![fork node menu](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/fork-menu.png)

Join Nodeも同様に rotateします。

![same as the last time](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/actionflow.png)

次はガードを設定しましょう。

ガードを設定するフローを選択し、"Show in" > "Explorer"を選択、左に表示されている Explorer上の要素を特定します。
Explorer上で特定した要素の右横にあるケバブボタン（︙）をクリックし"New object"を選択して"Create a new object"のダイアログを表示します。

![create a new object dialog](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/object.png)

"Object type"から”Literal Boolean”を選択し、Literal Boolean Propertiesを追加します。
すると、選択したフローに"[false]"と記載されたガードが表示されます。

![guard in succession flow](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/guard.png)

ガードの記載を変更するには、先ほど追加した要素の右側にあるケバブアイコン（︙）をクリックし"Edit Expression"を選択します。
"Edit Expression"のダイアログが表示されますので、記載を変更してください。
ダイアログの"UPDATE"ボタンを押下すると修正が反映されます。

（v2026.11.0では、doneに向かうフローの Expressionに"else"を入力して"UPDATE"ボタンを押下しても反映されないようです。これも今後のリリースで修正されると思います。）

![edit expression](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/edit.png)

スライド58の図のdecisionから出ている２つのフローはそれぞれ、"else"と"anotherDestination"のガード条件がつけられています。
"else"はSysMLv2仕様の予約語ですが、"anotherDestination"はInvalid expressionのエラーが表示されます。

![invalid expression](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/invalid.png)

これはガードに指定した"anotherDestination"が何者かわからないというエラーです。
"transportPassenger"にAttributeを追加して名前を"anotherDestination"にした後、もう一度ガードを設定します。
すると、エラーがなく設定できました。
Attributeを追加するには"transportPassenger"を右クリックして表示してコンテキストメニューを表示します。
コンテキストメニューから"Structure" > "New Attribute"を選択してください。

下図では"anotherDestination"の型を"Boolean"に設定しています。
この設定をするには"anotherDestination"を選択してDetailにある"Typed by"の右にある（･･･）を選択します。
表示されたダイアグラムの右側（Choices）で"ScalarValue" > "Boolean"を選択してダイアグラムの左側（Selected）に写し、"CLOSE"を押下すると設定できます。

![slide58 by syson](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/slide58-syson.png)

"Edit Expression"で"else"を入力できなかったため、ガード条件を"anotherDestination == false"にしました。
モデルの意味としては"else"を設定した場合と等価になりました。

## まとめ
今回は、v2026.11.0を用いて 前回と同じ ActionFlowの作成をしました。
機能の実装が進み、ActionFlowは概ね問題なく作成出来そうです。
Part Definitionや Part Usageを用いた構造のモデリングに加えて、Action Usageを用いた振舞いのモデリングも出来るようになったのは利用者にとって大きなメリットです。
次は StateTransitionについてみていきたいところですが、もう少し待ったほうが良さそうです。

他にもまだ機能があります。
引き続き解説をしますのでご期待ください。
